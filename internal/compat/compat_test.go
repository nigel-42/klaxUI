package compat

import "testing"

func TestClassifyStates(t *testing.T) {
	cases := []struct {
		version string
		want    string
	}{
		{"0.2.0", StateInRange},
		{"0.2.9", StateInRange},
		{"0.3.0", StateInRange},
		{"0.3.9", StateInRange},
		{"v0.2.0", StateInRange},
		{"0.2.0+main.4.abc1234", StateInRange},
		{"0.3.0+main.1.abc1234", StateInRange},
		{"0.1.9", StateOutOfRange},
		{"0.4.0", StateOutOfRange},
		{"1.0.0", StateOutOfRange},
		{"0.4.0+main.1.abc1234", StateOutOfRange},
		{"dev-20261229T194500Z-7c79f33", StateDev},
		{"dev-20261229T194500Z-deadbeef-dirty", StateDev},
		{"", StateUnavailable},
		{"not-a-version", StateUnavailable},
	}
	for _, tc := range cases {
		if got := Classify(tc.version); got != tc.want {
			t.Errorf("Classify(%q) = %s, want %s", tc.version, got, tc.want)
		}
	}
}

func TestSupportedRangeIsKlaxoff02And03(t *testing.T) {
	if SupportedRange != ">=0.2.0 <0.4.0" {
		t.Fatalf("range = %s", SupportedRange)
	}
}

func TestFromVersionAndUnavailable(t *testing.T) {
	got := FromVersion("0.2.1", "abc", "now")
	if got.State != StateInRange || got.SupportedRange != SupportedRange || got.Version != "0.2.1" {
		t.Fatalf("status = %+v", got)
	}
	missing := Unavailable()
	if missing.State != StateUnavailable || missing.SupportedRange != SupportedRange {
		t.Fatalf("unavailable = %+v", missing)
	}
}
