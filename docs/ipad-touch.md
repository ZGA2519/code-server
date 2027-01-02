# Using code-server with fingers

This fork adds controls for using VS Code on an iPad without a keyboard or
trackpad. A mouse, trackpad, hardware keyboard or Apple Pencil works as it does
in code-server. See [Installing on a server for an iPad](./ipad-install.md) to
set it up.

## Gestures

| Where    | Do this                     | What happens                                                        |
| -------- | --------------------------- | ------------------------------------------------------------------- |
| Anywhere | Hold for half a second      | Opens the context menu while your finger is still down              |
| Editor   | Hold or double tap a word   | Selects it and shows two handles and a bar with Cut, Copy and Paste |
| Editor   | Drag a handle               | Changes the selection, and scrolls near the top and bottom edges    |
| Terminal | Drag                        | Scrolls                                                             |
| Terminal | Hold a word                 | Selects it and shows the handles and a bar with Copy and Paste      |
| Terminal | Hold where there is no text | Offers to paste                                                     |

While the on-screen keyboard is open there is a row above it with the keys it
lacks. Ctrl and Cmd stay pressed until the next key.

Rows, tabs, menus and the icons at the side are at least 44 pixels large.

## Setting

`workbench.touch.enabled` is one of:

- `auto` (default): show the touch controls on devices with a touch screen.
- `on`: always show them.
- `off`: never show them, which gives you the same interface as code-server.

Reload the window after changing it, otherwise the size of controls stays the
same.

## Known limits

- The list of open editors in the explorer, and lists that are not trees, keep
  their small rows.
- While a key such as Ctrl is held by the key row, a hardware key that the row
  does not know, such as F1, does nothing. The same goes for letters that are
  not Latin, so switch to a Latin keyboard first.
- The arrows of the key row only move the cursor in editors and terminals.
- The close button of a tab in the background works once the tab is selected.
- Editors that were moved to a separate window have no key row.

## Checking on a real iPad

The tests use desktop browsers that act like an iPad, which cannot show
everything. Check these on the device, in Safari and from the Home Screen:

1. The application menu (☰) is above the side bar and not cut off.
2. Holding a file in the explorer opens the menu, and lifting the finger does
   not choose anything. Hold several times in a row, also in the editor, in the
   explorer again, and on a tab.
3. Holding a word in the editor selects it, without also showing the selection
   or the magnifier of Safari.
4. Copy in the editor and paste in another app, then the other way around. Do
   the same in the terminal. Safari may ask to allow pasting.
5. The key row is directly above the keyboard, also after rotating, and is
   hidden with a hardware keyboard.
6. There is no gap at the bottom after the keyboard closes.
7. Typing in languages that need an input method works in the editor and the
   terminal.
