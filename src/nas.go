package main

import (
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
)

// sys reads what the kernel tells about the network ports and the processor.
type sys struct{ root string }

func (s sys) read(p string) string {
	b, err := os.ReadFile(filepath.Join(s.root, p))
	if err != nil {
		return ""
	}
	return strings.TrimSpace(string(b))
}

func (s sys) number(p string) int64 {
	n, _ := strconv.ParseInt(s.read(p), 10, 64)
	return n
}

// Port is one network socket of the NAS.
type Port struct {
	Name   string `json:"name"`
	Up     bool   `json:"up"`
	Speed  int64  `json:"speed"`  // Mbit/s as agreed with the other end, 0 when not known
	Half   bool   `json:"half"`   // can only send or receive at a time
	Main   bool   `json:"main"`   // the way to the router
	Bond   string `json:"bond"`   // several ports joined to one
	Errors int64  `json:"errors"` // damaged packets so far
	Flaps  int64  `json:"flaps"`  // how often the link was lost so far
}

func (s sys) ports() []Port {
	var out []Port
	main := s.mainPort()
	list, _ := os.ReadDir(filepath.Join(s.root, "/sys/class/net"))
	for _, e := range list {
		n := e.Name()
		dir := "/sys/class/net/" + n
		// Real ports have a device behind them; bridges and containers do not.
		if _, err := os.Stat(filepath.Join(s.root, dir, "device")); err != nil && n != main {
			continue
		}
		if s.read(dir+"/type") != "1" {
			continue
		}
		p := Port{Name: n, Up: s.read(dir+"/carrier") == "1", Half: s.read(dir+"/duplex") == "half", Main: n == main,
			Errors: s.number(dir+"/statistics/rx_crc_errors") + s.number(dir+"/statistics/rx_frame_errors") + s.number(dir+"/statistics/tx_carrier_errors"),
			Flaps:  s.number(dir + "/carrier_down_count")}
		if v := s.number(dir + "/speed"); v > 0 {
			p.Speed = v
		}
		if m, err := os.Readlink(filepath.Join(s.root, dir, "master")); err == nil {
			p.Bond = filepath.Base(m)
			p.Main = p.Main || p.Bond == main
		}
		out = append(out, p)
	}
	sort.Slice(out, func(a, b int) bool { return out[a].Name < out[b].Name })
	return out
}

func (s sys) mainPort() string {
	best, metric := "", int64(1<<62)
	for i, line := range strings.Split(s.read("/proc/net/route"), "\n") {
		f := strings.Fields(line)
		if i == 0 || len(f) < 8 || f[1] != "00000000" {
			continue
		}
		if m, _ := strconv.ParseInt(f[6], 10, 64); m < metric {
			best, metric = f[0], m
		}
	}
	return best
}

// Core is the work of one processor core so far.
type Core struct{ Busy, All int64 }

func (s sys) cores() []Core {
	var out []Core
	for _, line := range strings.Split(s.read("/proc/stat"), "\n") {
		f := strings.Fields(line)
		if len(f) < 6 || !strings.HasPrefix(f[0], "cpu") || f[0] == "cpu" {
			continue
		}
		var c Core
		for i, x := range f[1:] {
			if i > 7 {
				break
			}
			n, _ := strconv.ParseInt(x, 10, 64)
			c.All += n
			if i != 3 && i != 4 { // idle and waiting for a disk
				c.Busy += n
			}
		}
		out = append(out, c)
	}
	return out
}

// busiest is the load of the most busy core between two looks, 0 to 1.
func busiest(a, b []Core) float64 {
	top := 0.0
	for i := range b {
		if i < len(a) && b[i].All > a[i].All {
			top = max(top, float64(b[i].Busy-a[i].Busy)/float64(b[i].All-a[i].All))
		}
	}
	return min(1, top)
}
