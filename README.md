# Orbwright

A companion app for Path of Exile 2: builds, loot, crafting and endgame. Not affiliated with or endorsed by Grinding Gear Games.

- `desktop/`: the Windows app. `npm ci` here and in `server/`, then `npm start` in `desktop/`.
- `server/`: the hourly check for patch changes. See [its README](server/README.md).

## Release a new version

Open **Actions**, then **Windows app**, press **Run workflow** and type the new version, such as `0.1.1`. GitHub builds the installer, installs and opens it as a check, and puts it on the Releases page. Everyone who has the app then sees "Version 0.1.1 is available" and can press **Update now**. Pushing a tag such as `v0.1.1` does the same.

The repository has to be public, because the app downloads updates and build news without signing in.

## Where things are

- `desktop/app/Main.dc.html` is the design and the app's logic. `npm run build` turns it into the interface.
- `desktop/src/guides.js` reads a pasted guide link. Mobalytics and Maxroll don't allow programs to read them, so there the player opens the page and hands it over.
- `desktop/src/explainer.js` asks Claude to explain a build, with the player's own API key.
- The updates are not signed with a certificate, so Windows warns when someone first runs the installer.
