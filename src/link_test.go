package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func fake(t *testing.T) sys {
	t.Helper()
	root := t.TempDir()
	put := func(p, text string) {
		p = filepath.Join(root, p)
		os.MkdirAll(filepath.Dir(p), 0o755)
		os.WriteFile(p, []byte(text+"\n"), 0o644)
	}
	port := func(n, speed, carrier string, device bool) {
		d := "sys/class/net/" + n + "/"
		put(d+"type", "1")
		put(d+"speed", speed)
		put(d+"carrier", carrier)
		put(d+"duplex", "full")
		put(d+"statistics/rx_crc_errors", "3")
		put(d+"carrier_down_count", "2")
		if device {
			put(d+"device/x", "")
		}
	}
	port("eth0", "1000", "1", true)
	port("eth1", "-1", "0", true)
	port("docker0", "10000", "1", false)
	put("proc/net/route", "Iface Destination Gateway Flags RefCnt Use Metric Mask MTU Window IRTT\neth0 00000000 0101A8C0 0003 0 0 100 00000000 0 0 0\ndocker0 000011AC 00000000 0001 0 0 0 0000FFFF 0 0 0")
	put("proc/stat", "cpu 1 1 1 1 1 1 1\ncpu0 100 0 100 800 0 0 0 0 0 0\ncpu1 10 0 10 980 0 0 0 0 0 0\nintr 1")
	return sys{root}
}

func TestPorts(t *testing.T) {
	p := fake(t).ports()
	if len(p) != 2 || p[0].Name != "eth0" || !p[0].Main || !p[0].Up || p[0].Speed != 1000 || p[0].Errors != 3 || p[0].Flaps != 2 || p[1].Up || p[1].Main || p[1].Speed != 0 {
		t.Fatalf("got %+v", p)
	}
}

func TestTheBusiestCoreCounts(t *testing.T) {
	a := fake(t).cores()
	if len(a) != 2 || a[0].Busy != 200 || a[0].All != 1000 {
		t.Fatalf("got %+v", a)
	}
	b := []Core{{Busy: 210, All: 1100}, {Busy: 110, All: 1100}}
	if got := busiest(a, b); got != 0.9 {
		t.Fatalf("got %v", got)
	}
}

func call(s *Server, method, url string, body any, v any) int {
	var b io.Reader
	if raw, ok := body.([]byte); ok {
		b = bytes.NewReader(raw)
	} else if body != nil {
		j, _ := json.Marshal(body)
		b = bytes.NewReader(j)
	}
	r := httptest.NewRequest(method, url, b)
	r.Header.Set("Cookie", "TMSESSNAME=s; X-Csrf-Token=t")
	r.Header.Set("X-Csrf-Token", "t")
	w := httptest.NewRecorder()
	s.ServeHTTP(w, r)
	if v != nil {
		json.Unmarshal(w.Body.Bytes(), v)
	}
	return w.Code
}

func TestSendingAndReceiving(t *testing.T) {
	s := newServer(fake(t), t.TempDir())
	srv := httptest.NewServer(s)
	defer srv.Close()
	req, _ := http.NewRequest("GET", srv.URL+"/v2/proxy/slowest-link/down?s=0.3", nil)
	req.Header.Set("Cookie", "TMSESSNAME=s; X-Csrf-Token=t")
	req.Header.Set("X-Csrf-Token", "t")
	at := time.Now()
	r, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	n, _ := io.Copy(io.Discard, r.Body)
	if d := time.Since(at); n < 1<<20 || d < 250*time.Millisecond || d > 2*time.Second || r.Header.Get("X-Accel-Buffering") != "no" {
		t.Fatalf("%d bytes in %v", n, d)
	}
	var got struct{ Bytes int }
	if call(s, "POST", "/up", make([]byte, 700_000), &got) != 200 || got.Bytes != 700_000 {
		t.Fatalf("got %+v", got)
	}
	w := httptest.NewRecorder()
	s.ServeHTTP(w, httptest.NewRequest("GET", "/down", nil))
	if w.Code != 401 {
		t.Fatalf("without login: %d", w.Code)
	}
}

func TestWhatHappenedDuringATest(t *testing.T) {
	src := fake(t)
	s := newServer(src, t.TempDir())
	var b struct{ ID string }
	call(s, "POST", "/begin", nil, &b)
	os.WriteFile(filepath.Join(src.root, "sys/class/net/eth0/statistics/rx_crc_errors"), []byte("45"), 0o644)
	var e struct {
		Bad, Port int64
		Half      bool
	}
	if call(s, "POST", "/end?id="+b.ID, nil, &e) != 200 || e.Bad != 42 || e.Port != 1000 || e.Half {
		t.Fatalf("got %+v", e)
	}
	if call(s, "POST", "/end?id="+b.ID, nil, nil) != 404 {
		t.Fatal("a test ends only once")
	}
}

func TestDiskTestLeavesNothingBehind(t *testing.T) {
	dir, _ := os.MkdirTemp(".", "disk")
	defer os.RemoveAll(dir)
	d := &DiskTest{dir: dir, limit: 32 << 20}
	if !d.Start() || d.Start() {
		t.Fatal("must run once at a time")
	}
	for i := 0; d.Get().Running && i < 200; i++ {
		time.Sleep(50 * time.Millisecond)
	}
	s := d.Get()
	if s.Step != "done" || s.Read <= 0 || s.Write <= 0 {
		t.Fatalf("got %+v", s)
	}
	if l, _ := os.ReadDir(dir); len(l) != 0 {
		t.Fatal("the test file is still there")
	}
}

func TestResultsAreKept(t *testing.T) {
	dir := t.TempDir()
	s := newServer(fake(t), dir)
	var a Result
	if call(s, "POST", "/result", Result{Name: "  Kitchen \n tablet " + strings.Repeat("x", 90), Down: 94, Up: 90}, &a) != 200 || a.ID == "" || len([]rune(a.Name)) != 60 {
		t.Fatalf("got %+v", a)
	}
	if call(s, "POST", "/result", Result{}, nil) != 400 {
		t.Fatal("empty results are refused")
	}
	s = newServer(fake(t), dir)
	if call(s, "PUT", "/name", map[string]string{"ID": a.ID, "Name": "Office"}, nil) != 200 {
		t.Fatal("rename")
	}
	var st struct{ Results []Result }
	call(s, "GET", "/state", nil, &st)
	if len(st.Results) != 1 || st.Results[0].Name != "Office" || st.Results[0].Down != 94 {
		t.Fatalf("got %+v", st)
	}
	call(s, "POST", "/remove", map[string]string{"ID": a.ID}, &st)
	if len(st.Results) != 0 {
		t.Fatal("remove")
	}
}
