# Changelog

<!-- <START NEW CHANGELOG ENTRY> -->

<!-- <END NEW CHANGELOG ENTRY> -->

# 0.1.32

- Add webspec tool.
- Add info icons to the Tools too.
- Fix launcher grid alignment when non-registered cards are added.
- Add a tab for how-to notebooks.
- Add xspec plotting to Tools.
- Regular maintenance.

# 0.1.31

- Fix the vscode icon that disappeared when moving it under Tools.

# 0.1.30

- Another fix for the info icon styling.

# 0.1.29

- Update the mast schema url to enable tracking.
- Fix scrollbar overlapping with the info icon.
- Enable commands to be run from custom urls.
- Move rendered docs and notebooks from Resources to Fornax category.

# 0.1.28

- Add kernel description icons

# 0.1.27

- Fix: ensure the notebooks kernels are hidden from the launcher
- Add an agent file.

# 0.1.26

- Add a 'Resources' section to launcher with rendered docs and notebooks.
- Make activity tracker prints the full cmd.
- Add Search box for documentation to jupyter lab top-right area.

# 0.1.25

- Add a custom message when saving read-only notebooks

# 0.1.24

- Fix types and allow js in web tools

# 0.1.23

- Add correct license file
- Add MAST schema explorer to the launcher.
- Add top processes in activity logger.

# 0.1.22

- Rename Introduction to Tutorials.

# 0.1.21

- Launcher style enhancements.

# 0.1.20

- Bug fix: 'Open in new tab' was not working because of /hub/ taget change
- some style improvement in the launcher.

# 0.1.19

- Fix activity setup bug.
- Add activity verbosity to the log

# 0.1.18

- Add jupyter_keepalive back that was removed by mistake in 0.1.17

# 0.1.17

- Bring cpu activity tracker from jupyter_cpu_alive
- Change launcher styles for a more compact display.

# 0.1.16

- Disable the update-notebooks command

# 0.1.15

- Remove the update notebook option from the menu.
- python style fixes

# 0.1.14

- Change the order of the menu items

# 0.1.13

- Add .mdv extension

# 0.1.12

- Switch document links to point to md instead of html

# 0.1.11

- Separate the intro and change log links

# 0.1.10

- Update the extension infrastructure code.
- Add HTM as a custom extension type that opens with html viewer (need for xmm PPS file)

# 0.1.9

- Add hub/spawn to the list to be opened in the same page.

# 0.1.8

- Force hub links (logout and control) to open in the same page

# 0.1.7

- Make 'Shutdown Server' open in the same page not a new one.

# 0.1.6

- Update docs links.

# 0.1.5

- Add 'Update Notebooks' link.

# 0.1.4

- Add back the link to main dash board
- Make Release Notes in a menu instead of submenu.

# 0.1.0

First prototype that adds:

- Fornax menu links to docs, logout and Server control, and keep-alive
- Add docs to the launcher
- Hide py-\* kernels from the launcher that are used for the demo notebooks. They are
  only visible in the drop down menu inside a notebook.

# 0.1.1

- Remove the confusing 'logout' link, and rename 'Server Control' -> 'Shutdown Server'
- Fix hub links to account for possible base_url in the hub.

# 0.1.2

- Add release-notes command

# 0.1.3

- Update links from .smce. to .sciencecloud.

# 0.1.4

- Add back the link to main dash board
- Make Release Notes in a menu instead of submenu.
