package proxy

import (
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

// Proxy forwards /api/* to the Klaxoff Admin API.
type Proxy struct {
	base    *url.URL
	token   string
	client  *http.Client
	onMutate func()
}

// New returns a reverse proxy. baseURL is the Klaxoff Admin API origin.
func New(baseURL, token string, onMutate func()) (*Proxy, error) {
	parsed, err := url.Parse(baseURL)
	if err != nil {
		return nil, err
	}
	return &Proxy{
		base:     parsed,
		token:    token,
		client:   &http.Client{Timeout: 30 * time.Second},
		onMutate: onMutate,
	}, nil
}

func (p *Proxy) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	path := strings.TrimPrefix(r.URL.Path, "/api")
	if path == "" {
		path = "/"
	}
	if removedAdapterRoute(path) {
		writeProxyError(w, http.StatusNotFound, "not found")
		return
	}
	target := *p.base
	target.Path = joinURLPath(p.base.Path, path)
	target.RawQuery = r.URL.RawQuery

	req, err := http.NewRequestWithContext(r.Context(), r.Method, target.String(), r.Body)
	if err != nil {
		writeProxyError(w, http.StatusBadGateway, "bad upstream request")
		return
	}
	copyHeaders(req.Header, r.Header)
	req.Header.Del("Host")
	req.Host = p.base.Host
	if p.token != "" {
		req.Header.Set("Authorization", "Bearer "+p.token)
	} else {
		req.Header.Del("Authorization")
	}

	resp, err := p.client.Do(req)
	if err != nil {
		writeProxyError(w, http.StatusBadGateway, "klaxoff api unavailable")
		return
	}
	defer resp.Body.Close()

	copyHeaders(w.Header(), resp.Header)
	w.WriteHeader(resp.StatusCode)
	_, _ = io.Copy(w, resp.Body)

	if p.onMutate != nil && isMutation(r.Method) {
		p.onMutate()
	}
}

func removedAdapterRoute(path string) bool {
	if path == "/core/adapters" || strings.HasPrefix(path, "/core/adapters/") {
		return true
	}
	if strings.HasPrefix(path, "/influent/") || strings.HasPrefix(path, "/effluent/") {
		return true
	}
	parts := strings.Split(strings.Trim(path, "/"), "/")
	if len(parts) >= 4 && parts[0] == "core" && (parts[1] == "targets" || parts[1] == "sources" || parts[1] == "ack-sources") {
		if _, err := strconv.ParseInt(parts[2], 10, 64); err != nil {
			return true
		}
	}
	return false
}

func isMutation(method string) bool {
	switch method {
	case http.MethodGet, http.MethodHead, http.MethodOptions:
		return false
	default:
		return true
	}
}

func joinURLPath(base, extra string) string {
	switch {
	case base == "" || base == "/":
		if extra == "" {
			return "/"
		}
		return extra
	case extra == "" || extra == "/":
		return base
	default:
		return strings.TrimRight(base, "/") + extra
	}
}

func copyHeaders(dst, src http.Header) {
	for key, values := range src {
		if hopByHop(key) {
			continue
		}
		dst.Del(key)
		for _, value := range values {
			dst.Add(key, value)
		}
	}
}

func hopByHop(key string) bool {
	switch http.CanonicalHeaderKey(key) {
	case "Connection", "Keep-Alive", "Proxy-Authenticate", "Proxy-Authorization",
		"Te", "Trailers", "Transfer-Encoding", "Upgrade":
		return true
	default:
		return false
	}
}

func writeProxyError(w http.ResponseWriter, status int, message string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_, _ = w.Write([]byte(`{"error":"` + message + `"}`))
}
