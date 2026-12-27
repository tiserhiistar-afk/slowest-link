package main

import (
	"errors"
	"math/rand/v2"
	"os"
	"path/filepath"
	"sync"
	"syscall"
	"time"
	"unsafe"
)

// DiskTest writes a file and reads it back, past the memory of the NAS, so
// that the speed of the disks themselves is seen.
type DiskTest struct {
	mu    sync.Mutex
	dir   string
	limit int64
	State DiskState
}

// DiskState is shown while the test runs and afterwards.
type DiskState struct {
	Running bool    `json:"running"`
	Step    string  `json:"step"` // write, read, done or the reason why not
	Part    float64 `json:"part"` // 0 to 1 of the running step
	Write   float64 `json:"write"`
	Read    float64 `json:"read"` // megabytes per second
	Direct  bool    `json:"direct"`
}

const (
	block    = 4 << 20
	diskTime = 5 * time.Second
)

var errSpace = errors.New("space")

func aligned(n int) []byte {
	b := make([]byte, n+4096)
	off := 4096 - int(uintptr(unsafe.Pointer(&b[0]))%4096)
	return b[off : off+n]
}

func (d *DiskTest) Get() DiskState {
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.State
}

func (d *DiskTest) set(f func(*DiskState)) {
	d.mu.Lock()
	f(&d.State)
	d.mu.Unlock()
}

// Start runs the test unless one is running already.
func (d *DiskTest) Start() bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.State.Running {
		return false
	}
	d.State = DiskState{Running: true, Step: "write"}
	go func() {
		err := d.run()
		d.set(func(s *DiskState) {
			s.Running, s.Step, s.Part = false, "done", 1
			if errors.Is(err, errSpace) {
				s.Step = "space"
			} else if err != nil {
				s.Step = "failed"
			}
		})
	}()
	return true
}

func (d *DiskTest) run() error {
	var fs syscall.Statfs_t
	if err := syscall.Statfs(d.dir, &fs); err != nil {
		return err
	}
	if int64(fs.Bavail)*int64(fs.Bsize) < 4*d.limit {
		return errSpace // never fill a disk that is nearly full
	}
	p := filepath.Join(d.dir, "speedtest.tmp")
	defer os.Remove(p)
	direct := true
	f, err := os.OpenFile(p, os.O_CREATE|os.O_TRUNC|os.O_RDWR|syscall.O_DIRECT, 0o600)
	if err != nil {
		direct = false
		if f, err = os.OpenFile(p, os.O_CREATE|os.O_TRUNC|os.O_RDWR, 0o600); err != nil {
			return err
		}
	}
	defer f.Close()
	d.set(func(s *DiskState) { s.Direct = direct })

	b := aligned(block)
	r := rand.NewChaCha8([32]byte{1, 2, 3, byte(time.Now().UnixNano())})
	r.Read(b)
	var n int64
	t := time.Now()
	for n < d.limit && time.Since(t) < diskTime {
		// Change a little in each block, so that nothing can be saved on.
		for i := 0; i < len(b); i += 4096 {
			b[i]++
		}
		if _, err := f.Write(b); err != nil {
			return err
		}
		n += block
		d.set(func(s *DiskState) {
			s.Part = min(1, max(float64(n)/float64(d.limit), time.Since(t).Seconds()/diskTime.Seconds()))
		})
	}
	if err := f.Sync(); err != nil {
		return err
	}
	speed := float64(n) / 1e6 / time.Since(t).Seconds()
	d.set(func(s *DiskState) { s.Write, s.Step, s.Part = speed, "read", 0 })
	if !direct {
		// Ask the kernel to forget the file, or it would be read from memory.
		syscall.Syscall6(syscall.SYS_FADVISE64, f.Fd(), 0, 0, 4, 0, 0)
	}
	if _, err := f.Seek(0, 0); err != nil {
		return err
	}
	var m int64
	t = time.Now()
	for m < n && time.Since(t) < diskTime {
		k, err := f.Read(b)
		if err != nil {
			return err
		}
		m += int64(k)
		d.set(func(s *DiskState) {
			s.Part = min(1, max(float64(m)/float64(n), time.Since(t).Seconds()/diskTime.Seconds()))
		})
	}
	speed = float64(m) / 1e6 / time.Since(t).Seconds()
	d.set(func(s *DiskState) { s.Read = speed })
	return nil
}
