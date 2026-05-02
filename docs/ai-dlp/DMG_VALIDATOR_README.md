# DMG Validator Integration Guide

## Quick Start

### Manual Validation
```bash
# Validate Admin app DMG
python dmg_validator.py --dmg dist_portable/ShieldAdmin.dmg --role admin

# Validate Employee app DMG
python dmg_validator.py --dmg dist_portable/ShieldEmployee.dmg --role employee

# Skip notarization check (for local dev builds)
python dmg_validator.py --dmg ShieldAdmin.dmg --role admin --skip-notarization
```

### Integration into CI/CD (GitHub Actions)

Add to `.github/workflows/package.yml` after the build step:

```yaml
- name: Validate DMG Installer
  run: |
    cd frontend
    python3 ../dmg_validator.py --dmg src-tauri/target/release/bundle/dmg/ShieldAdmin.dmg --role admin
    python3 ../dmg_validator.py --dmg src-tauri/target/release/bundle/dmg/ShieldEmployee.dmg --role employee
```

### Integration into `package.sh`

Add near the end of `package.sh` before the success message:

```bash
echo "🧪 Validating DMG installers..."
python3 dmg_validator.py --dmg "$DIST_DIR/ShieldAdmin.dmg" --role admin || exit 1
python3 dmg_validator.py --dmg "$DIST_DIR/ShieldEmployee.dmg" --role employee || exit 1
echo "✅ All DMG validations passed"
```

## Auto-Populating Checksums

The script expects checksums in `EXPECTED_CHECKSUMS` dict. To auto-generate these from a release artifact:

```bash
# After building DMGs, compute checksums:
sha256sum dist_portable/*.dmg > CHECKSUMS.txt

# Parse into Python dict:
python3 -c "
import hashlib, sys
files = ['ShieldAdmin.dmg', 'ShieldEmployee.dmg']
for f in files:
    h = hashlib.sha256(open(f, 'rb').read()).hexdigest()
    print(f'    \"{f}\": \"{h}\",')
"
```

## Exit Code Reference

| Code | Meaning |
|------|---------|
| 0    | All checks passed — DMG is production-ready |
| 1    | Checksum mismatch — DMG corrupted or tampered |
| 2    | Mount failed — DMG malformed |
| 3    | Bundle structure invalid — missing .app or executable |
| 4    | Binary execution failed — app broken |
| 5    | Sidecar missing — shield-backend not bundled |
| 6    | Security violation — signature/notarization failed |

## Test Coverage Summary

The validator covers these DMG_TEST_SUITE.md cases automatically:
- MOUNT-001: checksum verification
- MOUNT-004: mount + find app
- MOUNT-009: translocation detection
- SEC-001 / SEC-002 / SEC-003 / SEC-004: signature + notarization
- UNHAPPY-008: sidecar presence
- UNHAPPY-009: architecture check (file command)

Remaining test cases (P0-P1) require manual validation (UI/UX flows, permissions dialogs, network conditions).
