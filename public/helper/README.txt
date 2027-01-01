STINTCRAFT AUTO DROP HELPER
===========================

The helper lets Auto Drop post setup files into your iRacing setups folder
and your Le Mans Ultimate Settings folder from Firefox and Safari. Those
browsers cannot write to a folder directly.

REQUIREMENTS
------------
- Windows PC with iRacing or Le Mans Ultimate.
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
   iRacing: https://thibautieplayz.github.io/stintcraft-setup-studio/drop.html
   LMU:     https://thibautieplayz.github.io/stintcraft-setup-studio/drop-lmu.html
3. The page finds the helper and shows: Helper connected.
4. Drop your .sto (iRacing) or .svm (LMU) files, check the car and track,
   then click Post.
5. Each setup goes to:
   iRacing: <iRacing setups folder>\<car folder>\<track folder>\<file>.sto
   LMU:     <LMU Settings folder>\<track folder>\<file>.svm

To stop the helper, close its window or press Ctrl+C in it.

WHICH FOLDERS DOES IT USE?
--------------------------
iRacing:
- Documents\iRacing\setups
- OneDrive\Documents\iRacing\setups
- OneDrive - Personal\Documents\iRacing\setups

Le Mans Ultimate (auto-detected from your Steam library folders):
- <Steam>\steamapps\common\Le Mans Ultimate\UserData\player\Settings

Both paths are shown in the helper window and on the Auto Drop page.

To use different folders, do one of these:
- Put the iRacing path in setups-path.txt next to the helper.
- Put the LMU path in lmu-setups-path.txt next to the helper.
- Start the helper from a terminal with:
  node stintcraft-helper.mjs --setups "D:\path\to\iRacing\setups" --lmu-setups "D:\path\to\Le Mans Ultimate\UserData\player\Settings"
- Set the STINTCRAFT_SETUPS_PATH or STINTCRAFT_LMU_SETUPS_PATH environment variable.

SAFETY
------
- The helper listens only on 127.0.0.1 (this PC). Other computers cannot reach it.
- It accepts requests from the Stintcraft Auto Drop pages only.
- It writes only .sto and .svm files inside the chosen setup folders.
- A file with the same name in the same folder is replaced.
- Close the helper window when you are done.

TROUBLESHOOTING
---------------
- "Node.js is not installed": install Node.js from https://nodejs.org/.
- The page still says the helper is offline: start the .cmd file, then click
  "Check again" on the Auto Drop page. Check that no firewall or antivirus
  blocks Node.js on 127.0.0.1.
- Port 49321 is already in use: the helper may already be running, or another
  program uses that port. Start with: node stintcraft-helper.mjs --port 49322
- Wrong folder: add setups-path.txt or lmu-setups-path.txt with the correct
  path, then restart.
