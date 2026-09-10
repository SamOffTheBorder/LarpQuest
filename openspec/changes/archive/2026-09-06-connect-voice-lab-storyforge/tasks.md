## 1. Combined launcher

- [x] 1.1 Add a root-level batch launcher that resolves and validates both delegated launchers before starting either one in its own console window.
- [x] 1.2 Provide clear success, missing-file, and exit-status messages without duplicating child launcher setup logic.

## 2. Documentation and verification

- [x] 2.1 Document the combined local-session launcher, URLs, prerequisites, and independent-service boundary in the root README.
- [x] 2.2 Validate batch syntax and both the success-path launcher references and missing-launcher guard without starting long-running services.
