// Health check of the distroless image, which has no shell or curl: exits 0 if the web UI responds.
package main

import (
	"net/http"
	"os"
	"time"
)

func main() {
	client := http.Client{Timeout: 4 * time.Second}
	response, err := client.Get("http://127.0.0.1:8025/")
	if err != nil || response.StatusCode != http.StatusOK {
		os.Exit(1)
	}
}
