// Slowest Link measures every part of the way from the disks of a TerraMaster
// NAS to the device in front of you and names the one that slows it down.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"
)

var version = "dev"

type stamped struct{ w io.Writer }

func (s stamped) Write(b []byte) (int, error) {
	_, err := fmt.Fprintf(s.w, "[%s] %s", time.Now().Format("2006-01-02 15:04:05"), b)
	return len(b), err
}

func env(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func listen(sock, dev string) (net.Listener, error) {
	if dev != "" {
		return net.Listen("tcp", dev)
	}
	if err := os.MkdirAll(filepath.Dir(sock), 0o755); err != nil {
		return nil, err
	}
	if err := os.Remove(sock); err != nil && !errors.Is(err, fs.ErrNotExist) {
		return nil, err
	}
	l, err := net.Listen("unix", sock)
	if err != nil {
		return nil, err
	}
	return l, os.Chmod(sock, 0o660)
}

func main() {
	show := flag.Bool("version", false, "print the version and stop")
	dev := flag.String("dev", "", "development: listen on this TCP address without the TOS login")
	web := flag.String("web", "", "development: folder with the page")
	root := flag.String("root", "/", "development: folder with a copy of /proc and /sys")
	flag.Parse()
	if *show {
		fmt.Println(version)
		return
	}
	log.SetFlags(0)
	log.SetOutput(stamped{os.Stdout})
	if os.Geteuid() == 0 && *dev == "" {
		log.Fatal("[ERROR] [main] refusing to run as root")
	}

	dir := env("SLOWEST_LINK_DATA", "/usr/local/slowest-link/data")
	if err := os.MkdirAll(dir, 0o750); err != nil {
		log.Fatalf("[ERROR] [main] cannot open the data folder: %v", err)
	}
	srv := newServer(sys{*root}, dir)
	srv.open, srv.web = *dev != "", *web

	l, err := listen(env("SLOWEST_LINK_SOCKET", "/var/api/slowest-link.sock"), *dev)
	if err != nil {
		log.Fatalf("[ERROR] [main] cannot listen: %v", err)
	}
	hs := &http.Server{Handler: srv, ReadHeaderTimeout: 10 * time.Second, IdleTimeout: 30 * time.Second, ErrorLog: log.Default()}
	go func() {
		if err := hs.Serve(l); !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("[ERROR] [main] server stopped: %v", err)
		}
	}()
	log.Printf("[INFO] [main] Slowest Link %s is ready", version)

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGTERM, syscall.SIGINT)
	defer stop()
	<-ctx.Done()

	end, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	hs.Shutdown(end)
	log.Print("[INFO] [main] stopped")
}
