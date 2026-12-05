# Checkmate Night Shift

A horror-themed PC chess game built with React, Electron, and SWI-Prolog. Progress through Easy, Medium, and Hard modes while surviving with three lives, eerie glitches, synthetic ambience, native Windows notifications, fake reset screens, and a retro security-camera interface.

## Download

Download the latest Windows installer from the [GitHub Releases](../../releases) page.

## Features
ONE TIME ONLY PLAY!!!!!
- Three difficulty levels: Easy, Medium, and Hard
- Three-life campaign system
- Full chess rules and move suggestions
- SWI-Prolog integration
- Retro surveillance-camera and horror-inspired interface
- Synthesized ambience and victory sound effects
- Random visual glitches and silhouette scares
- Shift countdown and power meter
- Windows-native notifications
- Windows reset and OOBE if loses on hard mode
- Hard Mode kiosk locking and saved-progress recovery
- Creepy NSIS installation and first-launch setup wizard

## Development

### Requirements

- Node.js
- npm
- SWI-Prolog for the Prolog thinking bridge

### Run locally

```bash
npm install
npm run electron:dev
```

### Build a Windows installer

```bash
npm run package
```

The installer is generated in `dist/`.

## Tech Stack

- React
- Vite
- Electron
- chess.js
- SWI-Prolog
- electron-builder
- Web Audio API

## Safety Note

The reset, OOBE, Hard Mode, notification, and self-removal features are game simulations or normal app-uninstall behavior. They do not delete user data, reset Windows, or wipe disks.


GLHV!!! and be careful out there!!!
