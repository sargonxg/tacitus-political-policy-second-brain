# Advantage

This lab shows how TACITUS policy objects (claims, review receipts, capsules) can sit on a full inherited application stack — while the **guaranteed local proof** today is the capsule-only developer workflow.

## Inspect first

```sh
bash scripts/demo_capsule.sh
# equivalent:
python3 scripts/check-capsule-release.py /tmp/tacitus-capsule-output-$(date +%s)
```

Then read [LOCAL_CAPSULE_RELEASE.md](./tacitus/LOCAL_CAPSULE_RELEASE.md) and the repository map in the README.

## Non-claims

A passing capsule check is not a clean-host EdgeQuake MVP acceptance. Full stack release gates remain open.

## CI / workflows

Workflows under `workflows-disabled/` (or similarly disabled Actions) stay **disabled** in this portfolio pass. The supported local claim is `demo_capsule.sh`, not a full hosted CI matrix.
