ThreadVis
=========

ThreadVis displays all messages in a conversation in a compact visual map, identifying the chronology of and contributors to a discussion and supporting navigating between messages in a thread.

For details see the add-on's homepage at <https://threadvis.github.io>.

## About this fork

This fork tracks upstream [threadvis/ThreadVis](https://github.com/threadvis/ThreadVis) and adds **folder pills**: above the visualisation, every folder the messages of the current thread are stored in is shown as a small pill, the folder of the selected message is highlighted. The message tooltip also shows the folder.

Fork versions append a fourth number to the upstream version (e.g. `3.6.24.1` is based on upstream `3.6.24`).

### Installation and automatic updates (Thunderbird / Betterbird)

1. Download the latest `threadvis-*.xpi` from [Releases](https://github.com/hndrk-fegko/ThreadVis/releases/latest).
2. In Thunderbird/Betterbird open *Add-ons and Themes*, click the gear icon and choose *Install Add-on From File…*.

The add-on's manifest points to [`updates.json`](updates.json) in this repository (`update_url`). Thunderbird/Betterbird checks it regularly (or via *Check for Updates* in the add-on manager) and installs new versions automatically.

### Releasing

Bump `src/version` and merge to `main`. The [Release workflow](.github/workflows/release.yml) builds the XPI, publishes a GitHub release `v<version>` and updates `updates.json`.

---
Copyright &copy; 2005-2007 Alexander C. Hubmann
Copyright &copy; 2007-2026 Alexander C. Hubmann-Haidvogel

ThreadVis started as part of Alexander C. Hubmann-Haidvogel's Master's Thesis titled [*ThreadVis for Thunderbird: A Thread Visualisation Extension for the Mozilla Thunderbird Email Client*](https://ftp.isds.tugraz.at/pub/theses/ahubmann.pdf) at Graz University of Technology, Austria.

ThreadVis is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. ThreadVis is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU Affero General Public License for more details.
