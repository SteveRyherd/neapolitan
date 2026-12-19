# Keyboard Shortcuts Guide

Keyboard shortcuts can significantly speed up your workflow when switching between environments. Chrome extensions can suggest shortcuts, but **cannot automatically set them** for security reasons.

## Configuration Instructions

To configure keyboard shortcuts for this extension:

1. **On Chrome**: Type `chrome://extensions/shortcuts` in your browser's address bar  
   **On Safari**: Go to Safari > Settings > Extensions > Select this extension > Shortcuts
2. Find "Neapolitan Domain Switcher" in the list
3. Click the pencil icon next to any command to set or change its shortcut
4. Press your desired key combination

**Note:** Chrome doesn't allow extensions to create direct links to `chrome://` URLs for security reasons. In Safari, you can access extension shortcuts through the Settings menu.

## Recommended Shortcut Schemes

Here are four shortcut schemes we recommend:

### <img src="../extension/icons/cone2_neapolitan.png" width="32" height="32" alt="Ice cream cone"> The Classic - 3 Stacked Scoops (Recommended)

*Keys on left side in a straight line, rows relate to environment level*

| Shortcut | Mnemonic | Action |
|----------|----------|--------|
| ⌥ W | W like **W**ebsite | Switch to Production |
| ⌥ S | S like **S**taging | Switch to Staging |
| ⌥ X | X like **X**code | Switch to Development |

### <img src="../extension/icons/tub_neapolitan.png" width="32" height="32" alt="Ice cream tub"> Neapolitan

*Uses the same keys as copy, paste, save. Chocolate, Strawberry, Vanilla.*

| Shortcut | Mnemonic | Action |
|----------|----------|--------|
| ⌥ C | C for **C**hocolate/**C**ode | Switch to Development |
| ⌥ S | S for **S**trawberry/**S**taging | Switch to Staging |
| ⌥ V | V for **V**anilla/**V**erified | Switch to Production |

### <img src="../extension/icons/flight_neapolitan.png" width="32" height="32" alt="Flight icon"> Easy as 1, 2, 3

*Number keys represent the natural development progression*

| Shortcut | Mnemonic | Action |
|----------|----------|--------|
| ⌥ 1 | 1st environment | Switch to Development |
| ⌥ 2 | 2nd environment | Switch to Staging |
| ⌥ 3 | 3rd environment | Switch to Production |

### <img src="../extension/icons/bananasplit_neapolitan.png" width="32" height="32" alt="Banana split"> Banana Split

*Direct initials, but discouraged as keys are far apart*

| Shortcut | Mnemonic | Action |
|----------|----------|--------|
| ⌥ D | D for **D**evelopment | Switch to Development |
| ⌥ S | S for **S**taging | Switch to Staging |
| ⌥ P | P for **P**roduction | Switch to Production |

## Tips for Using Keyboard Shortcuts

- Memorize one scheme and stick with it for the best results
- The scheme you choose might depend on your keyboard layout or personal preference
- For most users, we recommend "The Classic" scheme as it's ergonomic and intuitive

## Projects with several servers of one type

A shortcut goes to the first server of its type in the project. If the tab is already on a server of that type, the shortcut moves to the next one, so pressing it repeatedly steps through, for example, every staging server.
