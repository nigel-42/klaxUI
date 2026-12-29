package compat

import (
	"strconv"
	"strings"
)

// SupportedRange is the Klaxoff version range this klaxUI build supports.
const SupportedRange = ">=0.1.0 <0.2.0"

const (
	StateInRange     = "in_range"
	StateOutOfRange  = "out_of_range"
	StateUnavailable = "unavailable"
	StateDev         = "dev"
)

// Status is the Klaxoff version check result published to the SPA.
type Status struct {
	Version        string `json:"version"`
	Commit         string `json:"commit,omitempty"`
	BuildTime      string `json:"build_time,omitempty"`
	State          string `json:"state"`
	SupportedRange string `json:"supported_range"`
}

type parsed struct {
	major, minor, patch int
}

// Classify maps a Klaxoff version string to a compatibility state.
func Classify(version string) string {
	version = strings.TrimSpace(version)
	if version == "" {
		return StateUnavailable
	}
	if strings.HasPrefix(version, "dev-") {
		return StateDev
	}
	got, ok := parse(version)
	if !ok {
		return StateUnavailable
	}
	min, _ := parse("0.1.0")
	max, _ := parse("0.2.0")
	if compare(got, min) >= 0 && compare(got, max) < 0 {
		return StateInRange
	}
	return StateOutOfRange
}

// Unavailable returns the status used when Klaxoff cannot be read.
func Unavailable() Status {
	return Status{State: StateUnavailable, SupportedRange: SupportedRange}
}

// FromVersion builds a status from a fetched Klaxoff version payload.
func FromVersion(version, commit, buildTime string) Status {
	return Status{
		Version:        version,
		Commit:         commit,
		BuildTime:      buildTime,
		State:          Classify(version),
		SupportedRange: SupportedRange,
	}
}

func parse(version string) (parsed, bool) {
	version = strings.TrimPrefix(strings.TrimSpace(version), "v")
	if i := strings.IndexByte(version, '+'); i >= 0 {
		version = version[:i]
	}
	if i := strings.IndexByte(version, '-'); i >= 0 {
		version = version[:i]
	}
	parts := strings.Split(version, ".")
	if len(parts) != 3 {
		return parsed{}, false
	}
	major, err1 := strconv.Atoi(parts[0])
	minor, err2 := strconv.Atoi(parts[1])
	patch, err3 := strconv.Atoi(parts[2])
	if err1 != nil || err2 != nil || err3 != nil || major < 0 || minor < 0 || patch < 0 {
		return parsed{}, false
	}
	return parsed{major, minor, patch}, true
}

func compare(a, b parsed) int {
	switch {
	case a.major != b.major:
		return a.major - b.major
	case a.minor != b.minor:
		return a.minor - b.minor
	default:
		return a.patch - b.patch
	}
}
