package main

import (
	"encoding/json"
	"io"
	"math/rand/v2"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Server answers the page. It sits behind the TOS proxy, which has already
// checked the login; the two platform headers are required here as well.
type Server struct {
	src   sys
	disk  *DiskTest
	dir   string
	mu    sync.Mutex
	marks map[string]mark // where a test began
	noise []byte
	open  bool   // development only: no TOS in front
	web   string // development only: folder with the page
}

type mark struct {
	at    time.Time
	ports []Port
	cores []Core
}

func newServer(src sys, dir string) *Server {
	s := &Server{src: src, dir: dir, disk: &DiskTest{dir: dir, limit: 1 << 30}, marks: map[string]mark{}, noise: make([]byte, 4<<20)}
	r := rand.NewChaCha8([32]byte{9})
	r.Read(s.noise) // cannot be made smaller by any compression on the way
	os.Remove(filepath.Join(dir, "speedtest.tmp"))
	return s
}

func signedIn(r *http.Request) bool {
	token := r.Header.Get("X-Csrf-Token")
	if token == "" {
		return false
	}
	session, same := false, false
	for _, line := range r.Header.Values("Cookie") {
		for _, part := range strings.Split(line, ";") {
			k, v, ok := strings.Cut(strings.TrimSpace(part), "=")
			if !ok {
				continue
			}
			switch k {
			case "TMSESSNAME":
				session = session || v != ""
			case "X-Csrf-Token":
				same = same || v == token
			}
		}
	}
	return session && same
}

// Result is one finished test, as the page calculated it.
type Result struct {
	ID    string  `json:"id"`
	At    int64   `json:"t"`
	Name  string  `json:"name"`  // "Kitchen, tablet"
	Down  float64 `json:"down"`  // Mbit/s from the NAS to the device
	Up    float64 `json:"up"`    // Mbit/s from the device to the NAS
	Ping  float64 `json:"ping"`  // milliseconds
	Shake float64 `json:"shake"` // how much the speed went up and down, 0 to 1
	Read  float64 `json:"read"`  // MB/s of the disks, 0 when not tested
	Write float64 `json:"write"`
	Port  int64   `json:"port"` // Mbit/s of the port of the NAS
	Core  float64 `json:"core"` // load of the busiest core of the NAS
	Bad   int64   `json:"bad"`  // packets damaged during the test
	Half  bool    `json:"half"`
}

const keepResults = 200

func (s *Server) results() []Result {
	var l []Result
	b, err := os.ReadFile(filepath.Join(s.dir, "results.json"))
	if err == nil {
		json.Unmarshal(b, &l)
	}
	return l
}

func (s *Server) store(l []Result) error {
	if len(l) > keepResults {
		l = l[len(l)-keepResults:]
	}
	b, err := json.MarshalIndent(l, "", " ")
	if err != nil {
		return err
	}
	p := filepath.Join(s.dir, "results.json")
	if err := os.WriteFile(p+".tmp", b, 0o640); err != nil {
		return err
	}
	return os.Rename(p+".tmp", p)
}

func clip(s string, n int) string {
	r := []rune(strings.Join(strings.Fields(s), " "))
	if len(r) > n {
		r = r[:n]
	}
	return string(r)
}

func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h := w.Header()
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Cache-Control", "no-store")
	// The proxy may hand over the full path or only its end. Both work.
	name := path.Base(path.Clean("/" + r.URL.Path))
	if s.open && s.web != "" && r.Method == http.MethodGet && (r.URL.Path == "/" || strings.Contains(name, ".")) {
		http.FileServer(http.Dir(s.web)).ServeHTTP(w, r)
		return
	}
	if r.Method == http.MethodOptions {
		h.Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		h.Set("Access-Control-Allow-Headers", "Content-Type, X-Csrf-Token, Cookie")
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if name == "health" {
		reply(w, http.StatusOK, map[string]string{"status": "ok", "version": version})
		return
	}
	if !s.open && !signedIn(r) {
		reply(w, http.StatusUnauthorized, map[string]string{"error": "sign in"})
		return
	}
	switch name + " " + r.Method {
	case "state GET":
		s.mu.Lock()
		l := s.results()
		s.mu.Unlock()
		reply(w, http.StatusOK, map[string]any{"version": version, "ports": s.src.ports(), "results": append([]Result{}, l...), "settings": s.settings()})
	case "ping GET":
		w.WriteHeader(http.StatusNoContent)
	case "down GET":
		s.down(w, r)
	case "up POST":
		n, _ := io.Copy(io.Discard, http.MaxBytesReader(w, r.Body, 64<<20))
		reply(w, http.StatusOK, map[string]int64{"bytes": n})
	case "begin POST":
		s.begin(w)
	case "end POST":
		s.end(w, r)
	case "disk POST":
		s.disk.Start()
		reply(w, http.StatusOK, s.disk.Get())
	case "disk GET":
		reply(w, http.StatusOK, s.disk.Get())
	case "result POST":
		s.add(w, r)
	case "name PUT", "remove POST":
		s.change(w, r, name)
	case "settings PUT":
		var v Settings
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&v) != nil {
			reply(w, http.StatusBadRequest, map[string]string{"error": "unreadable"})
			return
		}
		v = v.clean()
		b, _ := json.Marshal(v)
		if err := os.WriteFile(filepath.Join(s.dir, "settings.json"), b, 0o640); err != nil {
			reply(w, http.StatusInternalServerError, map[string]string{"error": "not saved"})
			return
		}
		reply(w, http.StatusOK, map[string]any{"settings": v})
	default:
		reply(w, http.StatusNotFound, map[string]string{"error": "unknown request"})
	}
}

// Settings are the few choices of the owner.
type Settings struct {
	Lang string `json:"lang"`
}

func (v Settings) clean() Settings {
	if len(v.Lang) > 5 || strings.Trim(v.Lang, "abcdefghijklmnopqrstuvwxyz-") != "" {
		v.Lang = ""
	}
	return v
}

func (s *Server) settings() (v Settings) {
	if b, err := os.ReadFile(filepath.Join(s.dir, "settings.json")); err == nil {
		json.Unmarshal(b, &v)
	}
	return v.clean()
}

func reply(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(v)
}

// down sends noise until the page has seen enough, at most twelve seconds.
func (s *Server) down(w http.ResponseWriter, r *http.Request) {
	h := w.Header()
	h.Set("Content-Type", "application/octet-stream")
	h.Set("X-Accel-Buffering", "no") // the web server must not collect it first
	sec, _ := strconv.ParseFloat(r.URL.Query().Get("s"), 64)
	if sec <= 0 || sec > 12 {
		sec = 6
	}
	end := time.Now().Add(time.Duration(sec * float64(time.Second)))
	const piece = 256 << 10
	for i := 0; time.Now().Before(end) && r.Context().Err() == nil; i++ {
		o := (i * piece) % len(s.noise)
		if _, err := w.Write(s.noise[o : o+piece]); err != nil {
			return
		}
	}
}

// begin and end enclose a test. What the NAS did in between is part of the result.
func (s *Server) begin(w http.ResponseWriter) {
	id := strconv.FormatInt(time.Now().UnixNano(), 36)
	s.mu.Lock()
	for k, m := range s.marks {
		if time.Since(m.at) > time.Minute*5 {
			delete(s.marks, k)
		}
	}
	s.marks[id] = mark{time.Now(), s.src.ports(), s.src.cores()}
	s.mu.Unlock()
	reply(w, http.StatusOK, map[string]string{"id": id})
}

func (s *Server) end(w http.ResponseWriter, r *http.Request) {
	id := r.URL.Query().Get("id")
	s.mu.Lock()
	m, ok := s.marks[id]
	delete(s.marks, id)
	s.mu.Unlock()
	if !ok {
		reply(w, http.StatusNotFound, map[string]string{"error": "no such test"})
		return
	}
	now := s.src.ports()
	bad, half, speed := int64(0), false, int64(0)
	for _, p := range now {
		if !p.Main || !p.Up {
			continue
		}
		half = half || p.Half
		// One device uses only one of several joined ports, so the fastest counts.
		speed = max(speed, p.Speed)
		if i := slices.IndexFunc(m.ports, func(q Port) bool { return q.Name == p.Name }); i >= 0 && p.Errors > m.ports[i].Errors {
			bad += p.Errors - m.ports[i].Errors
		}
	}
	reply(w, http.StatusOK, map[string]any{"core": busiest(m.cores, s.src.cores()), "bad": bad, "half": half, "port": speed})
}

func (s *Server) add(w http.ResponseWriter, r *http.Request) {
	var v Result
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192)).Decode(&v) != nil || v.Down < 0 || v.Up < 0 || v.Down+v.Up == 0 {
		reply(w, http.StatusBadRequest, map[string]string{"error": "unreadable"})
		return
	}
	v.At = time.Now().UnixMilli()
	v.ID, v.Name = strconv.FormatInt(v.At, 36), clip(v.Name, 60)
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := s.store(append(s.results(), v)); err != nil {
		reply(w, http.StatusInternalServerError, map[string]string{"error": "not saved"})
		return
	}
	reply(w, http.StatusOK, v)
}

func (s *Server) change(w http.ResponseWriter, r *http.Request, what string) {
	var v struct{ ID, Name string }
	json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&v)
	s.mu.Lock()
	defer s.mu.Unlock()
	l := s.results()
	i := slices.IndexFunc(l, func(x Result) bool { return x.ID == v.ID })
	if i < 0 {
		reply(w, http.StatusNotFound, map[string]string{"error": "no such result"})
		return
	}
	if what == "name" {
		l[i].Name = clip(v.Name, 60)
	} else {
		l = slices.Delete(l, i, i+1)
	}
	if err := s.store(l); err != nil {
		reply(w, http.StatusInternalServerError, map[string]string{"error": "not saved"})
		return
	}
	reply(w, http.StatusOK, map[string]any{"results": append([]Result{}, l...)})
}
