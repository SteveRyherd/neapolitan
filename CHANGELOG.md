# Changelog

All notable changes to the Neapolitan Domain Switcher will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.0] - 2026-12-19

### Added
- A project can now have any number of servers, not just one each of Development, Staging and Production. Each server has a type (which sets its colour, icon and shortcut), an optional label shown in the popup, and can be reordered or removed
- Keyboard shortcuts cycle: pressing the Staging shortcut while already on a staging server moves to the next staging server in the project
- The popup highlights the exact server the tab is on and is headed with that server's label

### Fixed
- Saved environments could be wiped: opening the options page just after the browser had been idle showed an empty list, and saving then replaced the stored configuration
- Keyboard shortcuts and the popup sometimes did nothing, or reported "No matching environment", on first use after the browser had been idle
- Hosts entered with a trailing slash, a pasted `https://`, or capital letters never matched; they are now cleaned up on save, and hosts saved by earlier versions match without re-saving
- A host entered with a path produced a broken URL when switching; the path is now removed on save, with a notice
- Servers on the same host but different ports (`localhost:3000` / `localhost:4000`) were all treated as the first one
- "Create Configuration" dropped the port, so a configuration made from `localhost:3000` switched back to port 80
- When two configured hosts both matched (for example `example.com` and `app.example.com`), the first one listed won; the most specific now wins
- Two environments with the same name showed the first one's servers for both
- Choosing Dark Mode by hand reverted to the previous theme
- Toolbar icons on already-open tabs did not update after changing the configuration
- Middle-click and Ctrl/Cmd-click in the popup now open the environment in a new tab
- The popup no longer offers to create a configuration for browser pages such as `chrome://extensions`

### Changed
- Entering a server with `https://` makes switching go straight to HTTPS for that server; servers entered without a scheme still use `http://`
- The options page rejects an invalid host, or the same host entered twice in one environment, instead of saving it
- The Poppins font is now bundled with the extension; the popup and options page no longer request it from Google Fonts
- The Creative Commons badges on the Credits tab are bundled too, so the extension's own pages make no third-party requests
- Removed a leftover matching rule specific to `lexisnexis.com` hosts
- Added tests for matching, URL rewriting, and service-worker start-up (`node --test tests/*.test.mjs`)

### Added
- Landing page at [neapolitan.page](https://neapolitan.page) (Cloudflare Pages, source in `/docs/`)
- Custom 404 page with original dropped-cone artwork
- `homepage_url` and `author` fields in `manifest.json`

### Changed
- Renamed the "Familiar Keys" keyboard scheme to "Neapolitan"
- Framed keyboard-scheme images with a rounded border and soft shadow on the landing page

## [1.0.1] - 2025-08-28

### Added
- Option to open the options page in its own tab (closes bug #3)

### Fixed
- Header styling now scoped correctly; popup title margins corrected
- Preview header gap in the options preview pane

## [1.0.0] - 2025-05-01
First official public release on the Chrome Web Store.

### Added
- Chrome Web Store icon set
- Build scripts (`build-chrome.sh`, `build-safari.sh`)

### Changed
- Removed `.md` files from the packaged build output

## [1.0.0-rc.1] - 2025-04-30
First official release candidate after 12 years of internal development.

### Added
- Modern browser extension architecture using Manifest V3
- Multi-browser support (Chrome, Safari)
- Environment detection and switching between development, staging, and production
- Visual indicators for current environment status
- Four recommended keyboard shortcut schemes for efficient workflow
- Customizable environment configurations through options page
- Theming system with support for:
  - Default "Neapolitan" theme (vanilla, strawberry, chocolate)
  - Dark mode
  - Light mode
  - High contrast mode for accessibility
- System theme detection and syncing
- Settings management with auto-save
- Emoji or text indicators based on user preference
- Comprehensive options page with multiple tabs:
  - Environment configuration
  - Settings customization
  - Keyboard shortcuts guidance
  - Credits information
- Path and query preservation when switching environments

### Technical Features
- CSS variable-based design system for consistent styling
- Centralized theme manager for cross-component styling
- Service worker background script for performance
- Component-based UI architecture
- Environment-specific visual styling (colors, icons)
- Keyboard shortcut system with multiple scheme options
- Flexible environment configuration storage

### Documentation
- Keyboard shortcuts guide
- Safari installation instructions
- Demo creation guidance
- Clear visual indicators for active environment

## Earlier History
This project was developed 12 years ago then shelved for a significant time, with significant modernization efforts to align with current browser extension standards and web development practices. The 1.0.0 release represents the first official public version.
