STINTCRAFT AUTO DROP HELPER
===========================

The helper lets Auto Drop post .sto setups into your iRacing setups folder
from Firefox and Safari. Those browsers cannot write to a folder directly.

REQUIREMENTS
------------
- Windows PC with iRacing.
- Node.js LTS. Download it from https://nodejs.org/ and install it with the
  default options. The helper needs Node.js 18 or newer. It uses no packages.

FILES
-----
- Start-Auto-Drop-Helper.cmd : start the helper on Windows.
- stintcraft-helper.mjs      : the helper program.

Keep these two files in the same folder.

HOW TO USE
----------
1. Double-click Start-Auto-Drop-Helper.cmd.
   A black window opens. Keep it open while you post setups.
2. Open Auto Drop in Firefox or Safari:
   https://thibautieplayz.github.io/stintcraft-setup-studio/drop.html
3. The page finds the helper and shows: Helper connected.
4. Drop your .sto files, check the car and track, then click Post.
5. Each setup goes to:
   <iRacing setups folder>\<car folder>\<track folder>\<file>.sto

To stop the helper, close its window or press Ctrl+C in it.

WHICH FOLDER DOES IT USE?
-------------------------
The helper looks for:
- Documents\iRacing\setups
- OneDrive\Documents\iRacing\setups
- OneDrive - Personal\Documents\iRacing\setups

The path is shown in the helper window and on the Auto Drop page.

To use a different folder, do one of these:
- Put the full folder path in a file named setups-path.txt next to the helper.
- Start the helper from a terminal with:
  node stintcraft-helper.mjs --setups "D:\path\to\iRacing\setups"
- Set the STINTCRAFT_SETUPS_PATH environment variable.

SAFETY
------
- The helper listens only on 127.0.0.1 (this PC). Other computers cannot reach it.
- It accepts requests from the Stintcraft Auto Drop page only.
- It writes only .sto files inside the chosen setups folder.
- A file with the same name in the same car and track folder is replaced.
- Close the helper window when you are done.

TROUBLESHOOTING
---------------
- "Node.js is not installed": install Node.js from https://nodejs.org/.
- The page still says the helper is offline: start the .cmd file, then click
  "Check again" on the Auto Drop page. Check that no firewall or antivirus
  blocks Node.js on 127.0.0.1.
- Port 49321 is already in use: the helper may already be running, or another
  program uses that port. Start with: node stintcraft-helper.mjs --port 49322
- Wrong folder: add setups-path.txt with the correct path, then restart.
