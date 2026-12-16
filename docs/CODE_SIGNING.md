# Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

> **Status:** applied for, not active yet. Until the first signed release, the installer has no signature and Windows warns before opening it. This page says when that changes.

Once active, Windows shows **SignPath Foundation** as the publisher of Counter Pay.

## What is signed

Only Counter Pay's own Windows installer and program, built from the source code in this repository:

1. A version tag starts the [Release workflow](../.github/workflows/release.yml) on GitHub's own machines. Nobody builds a release on their PC.
2. It type-checks, runs every test, builds the installer and runs the packaged app's self-test.
3. An approver checks the release and approves its signing by hand, every time.

Open-source parts made by others (such as Electron) are included as their authors publish them.

## Who does what

| Role | Who |
| --- | --- |
| Committers and reviewers | [vikashpatel04](https://github.com/vikashpatel04) |
| Approvers | [vikashpatel04](https://github.com/vikashpatel04) |

Changes from anyone else arrive as pull requests, and a reviewer reads them before they are merged. Everyone with a role uses two-step login on GitHub and SignPath.

## Privacy

This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it, with one exception: **it asks GitHub whether a newer version exists**, at start and every 6 hours, and downloads it. GitHub sees the PC's internet address, as it does for any download ([GitHub's privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement)). Nothing about the shop, its payments or its customers is sent.

- The UPI ID, settings and History stay on the PC. There is no account, no analytics and no advertising.
- Amounts and QRs go only to the displays you add, over your own network or a cable.
- **Set up my Pi**, when you press it, makes the Raspberry Pi download its display driver from GitHub and system packages from its own software sources.

## What it changes on the PC

- It installs for the current Windows user only, without administrator rights.
- It starts when you sign in to Windows. Turn that off with **Start at login** in Settings.
- **To remove it:** Windows **Settings → Apps → Counter Pay → Uninstall**. Settings and History stay in `%APPDATA%\Counter Pay`; delete that folder to remove them too.

## Report a problem

If a signed file looks wrong, see [Reporting a vulnerability](SECURITY.md#reporting-a-vulnerability), or write to SignPath at support@signpath.io.
