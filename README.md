# Clean AI

**A private PC cleaner and file organizer for Windows 10 and 11.** See what takes up space, find double files, clear junk and sort messy folders. Your files stay on your PC, and you can undo.

[**Get Clean AI from the Microsoft Store**](https://apps.microsoft.com/detail/9pffcdrs64fn) (best choice) · [**Download Clean AI 1.9.0 for Windows**](https://github.com/alexloczy668-lab/clean-ai/raw/main/download/CleanAI-Setup-1.9.0.exe) (22 MB) · [Website](https://cleanaipc.com/) · [Guides](https://cleanaipc.com/guides.html)

![Clean AI 1.9 Home page: disk use and a short list of what you can free up](docs/assets/app-1.9-home.webp)

## What it does

- **See what takes up space.** A map of your disk, with the biggest files and folders.
- **Find double files.** Copies are confirmed with SHA-256, and one copy is always kept.
- **Clear old files and junk.** You choose what goes.
- **Sort messy folders.** You see the plan first. Nothing moves until you say yes.
- **Undo.** Removed files wait in the Clean AI bin until you empty it.

![Clean AI 1.9 list of double files with one copy marked to keep](docs/assets/app-1.9-double-files.webp)

## Privacy

- Scanning, sorting and duplicate checks run on your own PC. Your files are never uploaded.
- No ads and no usage tracking in the app.
- Sorting uses fixed local rules, not an online AI model.
- The plan check goes online with a licence key, if you have one, and an anonymous device ID. The [privacy policy](https://cleanaipc.com/privacy.html) lists everything that goes online.

## Price

Free for 11 days, with no account and no card. After that you pay once. See the [current price](https://cleanaipc.com/pricing.html).

## Which download?

- **Microsoft Store:** checked and signed by Microsoft, and it updates by itself.
- **Installer from this page:** the same app, plus an optional dock for the desktop. This file is not signed yet, so Windows may show "Windows protected your PC" with an unknown publisher. If you do not want to see that, use the Microsoft Store.

To check that you have the real file, its SHA-256 is:

```
2c19b802aba2859c9affda130dac5ef76f27244aece0f0b4a7f1e7d02bb14dc3
```

In PowerShell: `Get-FileHash .\CleanAI-Setup-1.9.0.exe`

## About this repository

This repository holds the Clean AI website. It also has the installer of the app. The app is not open source, so its source code is not here.

## Help

Made by Alex, one developer in Serbia. Read [about Clean AI](https://cleanaipc.com/about.html), or write to cleanai547@gmail.com.
