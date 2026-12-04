# Capsule-only local tour

Verified commands for the **guaranteed** local path in this repository: native-v2 capsule authoring, validation, inspection, and cited review documents. No PostgreSQL, Docker, model credentials, or full EdgeQuake stack.

This is not end-to-end application acceptance. Full-stack runtime verification remains unfinished.

## Prerequisites checked here

```bash
python3 --version
node --version
cargo +1.95.0 --version
rustc +1.95.0 --version
```

Recorded results in this environment:

- `Python 3.12.3`
- `v22.23.5`
- `cargo 1.95.0 (f2d3ce0bd 2026-03-21)`
- `rustc 1.95.0 (59807616e 2026-04-14)`

If `cargo +1.95.0` fails, install the toolchain yourself:

```bash
rustup toolchain install 1.95.0 --component cargo,clippy,rustfmt
```

## 1) Capsule developer release check

From the repository root, choose a **new** output directory (the script refuses to overwrite an existing path):

```bash
python3 scripts/check-capsule-release.py /tmp/tacitus-capsule-output-verify
```

Recorded result in this environment: **exit 0**. Summary from `receipt.json`:

- `status`: `capsule developer workflow passed`
- Real cases with 5 claims each and strict-date refusal: `compute-infrastructure-governance`, `humanitarian-access-analysis`, `nyc-heat-resilience`
- Synthetic authoring receipt retained; verified-date request rejected as required
- Scope statement on the receipt: local capsule/Node developer tools only — **not** full application, hosted marketplace, model, DB, browser accessibility, or live PRAXIS acceptance

Inspect after a successful run:

```bash
python3 -m json.tool /tmp/tacitus-capsule-output-verify/receipt.json | head
ls /tmp/tacitus-capsule-output-verify/real-capsules
head -n 20 /tmp/tacitus-capsule-output-verify/workspace/evidence/review.txt
```

Design contract: [tacitus/LOCAL_CAPSULE_RELEASE.md](tacitus/LOCAL_CAPSULE_RELEASE.md).

## 2) Teaching adventure (static, optional)

Separate from the capsule crates. Serves the House of Evidence demo only:

```bash
python3 -m http.server 8765 --bind 127.0.0.1 --directory tacitus-demo
```

Recorded result: `http://127.0.0.1:8765/index.html` and `mansion.png` both returned HTTP 200. Open that URL, then stop the server.

## 3) Onboarding docs link check

Scoped to `README.md` and this tour (avoids inherited EdgeQuake docs false positives):

```bash
python3 tests/docs_onboarding_links_test.py
```

## Related paths

- [../README.md](../README.md) — engineer map; capsule-only path is the guaranteed local entry
- [tacitus/LOCAL_CAPSULE_RELEASE.md](tacitus/LOCAL_CAPSULE_RELEASE.md) — capsule release boundaries
- [../IMPLEMENTATION_STATUS.md](../IMPLEMENTATION_STATUS.md) — full-application status
- [../TACITUS_GUIDE.md](../TACITUS_GUIDE.md) — purpose and research framing
