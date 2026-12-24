# Security policy

## Supported versions

Ember Run isn't released yet. Only the latest `main` branch is supported, and fixes land there.

## Reporting a vulnerability

**Please don't open a public issue for a security problem.** Report it privately through GitHub instead: go to the repository's **Security** tab and choose **Report a vulnerability** ([direct link](https://github.com/dutta14/ember-run/security/advisories/new)).

Please include:

- what the issue is and what an attacker could do with it
- steps to reproduce, such as a URL with parameters, a seed, a browser and version
- any fix you'd suggest

You'll get an acknowledgement within 7 days. Once the issue is confirmed, a fix or mitigation follows as soon as practical, and you'll be credited in the advisory unless you'd rather not be.

## Scope

Ember Run is a client-only browser game. It has no server and no accounts. Its only runtime network request loads the Manrope font from Google Fonts. It stores only settings and progress in the browser's `localStorage`.

The most relevant reports cover:

- script injection through URL parameters or stored data
- the `?debug=1` hook being reachable without the flag
- dependency vulnerabilities that affect the shipped bundle
- leaks in the CI workflow or its secrets

Performance problems, crashes from a deliberately corrupted `localStorage`, and issues that need a compromised browser are out of scope. Please open normal issues for those.
