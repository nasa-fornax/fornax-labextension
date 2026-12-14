// Copyright 2026, University of Maryland, All Rights Reserved

import { JupyterFrontEnd } from '@jupyterlab/application';
import {
  ICommandPalette,
  showDialog,
  Dialog,
  IFrame,
  MainAreaWidget
} from '@jupyterlab/apputils';
import { LabIcon } from '@jupyterlab/ui-components';
import { PageConfig } from '@jupyterlab/coreutils';
import { ILauncher } from '@jupyterlab/launcher';
import { Widget } from '@lumino/widgets';
import { INotebookTracker } from '@jupyterlab/notebook';

import fornaxSvg from '../style/fornax.svg';
import webspecSvg from '../style/webspec.svg';
import { executeUpdateNotebooks } from './handler';

const baseUrl = PageConfig.getBaseUrl();
const match = baseUrl.match(/^https?:\/\/[^/]+(\/[^/]+)\/user\/[^/]+\/?$/);
const hubBase = match ? match[1] : '/';

const fornaxIcon = new LabIcon({
  name: 'fornax:icon',
  svgstr: fornaxSvg
});

const webspecIcon = new LabIcon({
  name: 'fornax:webspec-icon',
  svgstr: webspecSvg
});

// Hold a naviration item options //
export interface INavCommandOptions {
  id: string;
  label: string;
  navlink: string;
  diag_body: string | null;
  target?: string;
  icon: LabIcon | undefined;
  inLabTab?: boolean;
}

// List of navigation items //
const navCommands: INavCommandOptions[] = [
  // navigate to the control panel
  {
    id: 'fornax:gh-docs',
    label: 'User Guide',
    diag_body: null,
    navlink: 'https://docs.fornax.sciencecloud.nasa.gov/',
    icon: fornaxIcon
  },
  {
    id: 'fornax:discourse',
    label: 'Help & Support',
    diag_body: null,
    navlink: 'https://discourse.fornax.sciencecloud.nasa.gov/',
    icon: fornaxIcon
  },
  {
    id: 'fornax:dashboard',
    label: 'Main Dashboard',
    diag_body: null,
    navlink: 'https://science-console.fornax.sciencecloud.nasa.gov/',
    icon: fornaxIcon
  },
  {
    id: 'fornax:cpanel',
    label: 'Shutdown Server',
    //diag_body: 'Are you sure you want to navigate to the scontrol panel?',
    diag_body: null,
    navlink: hubBase + '/hub/home',
    target: '_top',
    icon: undefined
  }
];

/*
Add a command to navigate somewhere
Input:
  - category (string): a label to group the commands,
  - options:INavCommandOptions: item properties,
  - palette: ICommandPalette,
  = app: JupyterFrontEnd
*/
export function CreateNavCommand(
  category: string,
  options: INavCommandOptions,
  palette: ICommandPalette,
  app: JupyterFrontEnd
): string {
  // Navigate to the requested location
  const command = options.id;
  const { target = '_blank' } = options;
  app.commands.addCommand(command, {
    label: options.label,
    icon: options.icon,
    execute: async (args: any) => {
      if (options.diag_body === null) {
        window.open(options.navlink, target);
      } else {
        const result = await showDialog({
          title: 'Confirmation',
          body: options.diag_body,
          buttons: [Dialog.cancelButton(), Dialog.okButton({ label: 'Yes' })]
        });
        const orig = args['origin'];
        if (result.button.accept) {
          console.debug(`Navigating to ${options.navlink}. Origin: ${orig}`);
          window.location.href = options.navlink;
        }
      }
    }
  });
  // add this command to the command palette
  // Adding it to the Fornax menu is done in schema.json
  palette.addItem({
    command: command,
    category,
    args: { origin: 'From the palette' }
  });

  return command;
}

/*
Create navigation commands. Call CreateNavCommand for each element in navCommands
Input:
  - category (string): a label to group the commands,
  - palette: ICommandPalette,
  - app: JupyterFrontEnd
*/
export function CreateNavCommands(
  category: string,
  palette: ICommandPalette,
  app: JupyterFrontEnd
) {
  navCommands.forEach(commandOptions => {
    CreateNavCommand(category, commandOptions, palette, app);
  });
}

/*
Add Launcher items
Input:
  - app: JupyterFrontEnd,
  - launcher: ILauncher,
*/
export function addLauncherItems(app: JupyterFrontEnd, launcher: ILauncher) {
  const xspecTargetCommand = 'xspec:open-viewer';
  const xspecLauncherCommand = 'fornax:xspec-open-viewer';
  const hasXspecCommand = app.commands.hasCommand(xspecTargetCommand);
  if (hasXspecCommand) {
    app.commands.addCommand(xspecLauncherCommand, {
      label: 'XSpec Plot Tool',
      icon: webspecIcon,
      execute: () => app.commands.execute(xspecTargetCommand)
    });
  }

  // add link to user guide
  launcher.add({
    command: 'fornax:introduction',
    category: 'Fornax',
    rank: -1002
  });
  launcher.add({
    command: 'fornax:dashboard',
    category: 'Fornax',
    rank: -1001
  });
  // launcher.add({
  //   command: 'fornax:gh-docs',
  //   category: 'Fornax',
  //   rank: -1000
  // });
  launcher.add({
    command: 'fornax:discourse',
    category: 'Fornax',
    rank: -900
  });
  if (hasXspecCommand) {
    launcher.add({
      command: xspecLauncherCommand,
      category: 'Tools',
      rank: -98
    });
  }
}

/*
Add Launcher styles. Ensures the order from css is used
Also fix the vs code icon that was removed when it is moved from
Notebook to the Tools section (Done by patching jupyter_vscode_proxy/__init__.py).
Input:
  - app: JupyterFrontEnd
*/
export function addLauncherStyles(app: JupyterFrontEnd) {
  app.restored.then(() => {
    const addVscodeIcon = (): void => {
      document
        .querySelectorAll(".jp-LauncherCard[title^='VS Code']")
        .forEach(card => {
          const icon = card.querySelector('.jp-LauncherCard-icon');
          if (icon && !icon.querySelector('.fornax-vscode-icon')) {
            const image = document.createElement('img');
            image.className = 'jp-Launcher-kernelIcon fornax-vscode-icon';
            image.src = `${PageConfig.getBaseUrl()}server-proxy/icon/vscode`;
            image.alt = 'VS Code';
            icon.querySelector('.jp-Icon-cover')?.remove();
            icon.append(image);
          }
        });
    };

    const knownSections = new Set([
      'Fornax',
      'Notebook',
      'Tools',
      'Other',
      'Console',
      'Jupytext',
      'Firefly',
      'Coding Agent'
    ]);

    const tagSections = (): void => {
      document.querySelectorAll('.jp-Launcher-sectionTitle').forEach(title => {
        const section = title.closest('.jp-Launcher-section');
        if (section && title.textContent) {
          const name = title.textContent.trim();
          section.setAttribute('data-section', name);
          if (!knownSections.has(name)) {
            section.classList.add('jp-Launcher-section-unknown');
          }
        }
      });

      addVscodeIcon();
    };

    // Tag on load
    tagSections();

    // Re-tag whenever the launcher re-renders
    const observer = new MutationObserver(mutations => {
      const launcherAffected = mutations.some(m =>
        Array.from(m.addedNodes).some(
          n =>
            (n as Element).classList?.contains('jp-Launcher-section') ||
            (n as Element).querySelector?.('.jp-Launcher-section')
        )
      );
      if (launcherAffected) {
        tagSections();
      } else {
        addVscodeIcon();
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  });
}

/**
 * Create a command that opens an HTML file in the JupyterLab interface
 * @param app - The JupyterFrontEnd application
 * @param palette - Command palette to add the command to
 * @param category - Category for the command palette
 */
export function addFilesLinksCommands(
  app: JupyterFrontEnd,
  palette?: ICommandPalette,
  category?: string
): void {
  type Links = {
    commandId: string;
    label: string;
    filePath: string;
    remoteUrl: string;
  };
  const links: Links[] = [
    {
      commandId: 'fornax:container-release-notes',
      label: 'Release Notes',
      filePath: 'fornax-notebooks/changes.mdv',
      remoteUrl:
        'https://github.com/nasa-fornax/fornax-images/blob/main/changes.md'
    },
    {
      commandId: 'fornax:introduction',
      label: 'Tutorial Notebooks',
      filePath: 'fornax-notebooks/introduction.mdv',
      remoteUrl:
        'https://github.com/nasa-fornax/fornax-images/blob/main/introduction.md'
    }
  ];
  for (const link of links) {
    const widget = new Widget();
    widget.node.innerHTML = `
      See the <a href="${link.remoteUrl}">${link.label}</a> on github for more information.
    `;
    app.commands.addCommand(link.commandId, {
      label: link.label,
      icon: fornaxIcon,
      execute: async () => {
        try {
          // Use JupyterLab's built-in document manager to open the HTML file
          await app.commands.execute('docmanager:open', {
            path: link.filePath,
            factory: 'Markdown Viewer'
          });
        } catch (error) {
          console.error('Error opening HTML file:', error);
          await showDialog({
            title: `${link.label} on GitHub`,
            body: widget as unknown as Dialog.IBodyWidget,
            buttons: [Dialog.okButton({ label: 'Close' })]
          });
        }
      }
    });

    // Add to command palette if provided
    if (palette && category) {
      palette.addItem({
        command: link.commandId,
        category: category
      });
    }
  }
}

/**
 * Create a command that updates the notebooks
 * @param app - The JupyterFrontEnd application
 * @param palette - Command palette to add the command to
 * @param category - Category for the command palette
 */
export function addUpdateNotebooksCommand(
  app: JupyterFrontEnd,
  palette?: ICommandPalette,
  category?: string
): void {
  const commandId = 'fornax:update-notebooks';
  const label = 'Update Notebooks';

  app.commands.addCommand(commandId, {
    label: label,
    execute: async () => {
      try {
        // Show confirmation dialog before updating
        const result = await showDialog({
          title: 'Update Notebooks',
          body: 'This will update Fornax notebooks. Any local changes may be overwritten. Continue?',
          buttons: [Dialog.cancelButton(), Dialog.okButton({ label: 'Update' })]
        });

        if (!result.button.accept) {
          return;
        }

        try {
          // Execute update script
          await executeUpdateNotebooks();

          // Show success message
          await showDialog({
            title: 'Update Complete',
            body: 'Notebooks have been successfully updated.',
            buttons: [Dialog.okButton({ label: 'OK' })]
          });
        } catch (error) {
          // Handle error properly
          const errorMessage =
            error instanceof Error ? error.message : String(error);

          await showDialog({
            title: 'Update Failed',
            body: 'Failed to update notebooks: \nTry running update-notebooks.sh command manually from the terminal.\nIf the issue persists, please contact support.',
            buttons: [Dialog.okButton({ label: 'OK' })]
          });

          console.error('Error updating notebooks:', errorMessage);
        }
      } catch (error) {
        console.error('Error in update notebooks command:', error);
      }
    }
  });

  // Add to command palette if provided
  if (palette && category) {
    palette.addItem({
      command: commandId,
      category: category
    });
  }
}

// ---- For adding links/commands to external urls --- //
// Define the properties for a Web Tab command
export interface IWebTabOptions {
  id: string;
  label: string;
  url: string;
  launcher_category?: string;
  rank?: number; // Optional: controls the position in the launcher
  icon?: LabIcon; // Optional: custom icon (default: fornaxIcon)
  proxy?: string; // Optional: proxy route name — loads via server-side proxy to bypass CSP
  proxyPath?: string; // Optional: specific file to load via proxy (default: '')
}

/**
 * Generic function to create a command that opens a URL in a JupyterLab tab
 */
export function createWebTabCommand(
  app: JupyterFrontEnd,
  palette: ICommandPalette,
  launcher: ILauncher,
  category: string,
  options: IWebTabOptions
): void {
  app.commands.addCommand(options.id, {
    label: options.label,
    icon: options.icon ?? fornaxIcon,
    execute: () => {
      // Resolve the URL: use the server-side proxy when configured
      let targetUrl = options.url;
      if (options.proxy) {
        const proxyPath = options.proxyPath ?? '';
        targetUrl = `${baseUrl}fornax-labextension/proxy/${options.proxy}/${proxyPath}`;
      }

      // 1. Create an IFrame pointing to the URL
      const iframe = new IFrame({
        sandbox: [
          'allow-scripts',
          'allow-same-origin',
          'allow-popups',
          'allow-forms'
        ]
      });
      iframe.url = targetUrl;

      // 2. Wrap it in a MainAreaWidget
      const widget = new MainAreaWidget({ content: iframe });
      widget.id = `${options.id}-${Date.now()}`; // Ensure unique ID if opened multiple times
      widget.title.label = options.label;
      widget.title.icon = options.icon ?? fornaxIcon;
      widget.title.closable = true;

      // 3. Attach it to the main lab area
      app.shell.add(widget, 'main');
    }
  });

  // Add to command palette
  palette.addItem({
    command: options.id,
    category: category
  });

  // Add to launcher
  launcher.add({
    command: options.id,
    category: options.launcher_category ?? 'Tools',
    rank: options.rank ?? -800
  });
}

/**
 * Iterate through your custom URLs and register them using the generic function
 */
export function addCustomWebTabs(
  app: JupyterFrontEnd,
  palette: ICommandPalette,
  launcher: ILauncher,
  category: string
): void {
  // ADD ALL YOUR CUSTOM URLS HERE
  const customTabs: IWebTabOptions[] = [
    {
      id: 'fornax:web-tab-mast-schema',
      label: 'MAST schema browser',
      url: 'https://mast.stsci.edu/schema_browser/#/?embed=FORNAX',
      launcher_category: 'Tools',
      rank: -100
    },
    {
      id: 'fornax:web-tab-webspec',
      label: 'WebSpec',
      url: 'https://heasarc.gsfc.nasa.gov/Tools/webspec-js/index-nohead.html',
      icon: webspecIcon,
      proxy: 'webspec',
      proxyPath: 'index-nohead.html',
      launcher_category: 'Tools',
      rank: -99
    },
    {
      id: 'fornax:web-tab-fornax-docs',
      label: 'Fornax Documentation',
      url: 'https://docs.fornax.sciencecloud.nasa.gov/',
      launcher_category: 'Fornax',
      rank: -200
    },
    {
      id: 'fornax:web-tab-fornax-nb',
      label: 'Demo Notebooks (Rendered)',
      url: 'https://nasa-fornax.github.io/fornax-demo-notebooks/',
      launcher_category: 'Fornax',
      rank: -199
    },
    {
      id: 'fornax:web-tab-fornax-howtos',
      label: 'How to Notebooks (Rendered)',
      url: 'https://nasa-fornax.github.io/fornax-howtos/',
      launcher_category: 'Fornax',
      rank: -198
    },
    {
      id: 'fornax:web-tab-irsa-nb',
      label: 'IRSA Tutorials (Rendered)',
      url: 'https://caltech-ipac.github.io/irsa-tutorials/',
      launcher_category: 'Fornax',
      rank: -195
    },
    {
      id: 'fornax:web-tab-heasarc-nb',
      label: 'HEASARC Tutorials (Rendered)',
      url: 'https://heasarc.github.io/heasarc-tutorials/',
      launcher_category: 'Fornax',
      rank: -190
    },
    {
      id: 'fornax:web-tab-mast-nb',
      label: 'MAST Tutorials (Rendered)',
      url: 'https://spacetelescope.github.io/mast_notebooks/intro.html',
      launcher_category: 'Fornax',
      rank: -185
    }
    // Just add more objects here as needed!
  ];

  // Loop through and create a command/tab for each one
  customTabs.forEach(tab => {
    createWebTabCommand(app, palette, launcher, category, tab);
  });
}

/**
 * Execute registered JupyterLab commands from links using the
 * `#fornax-command:<command-id>` URL format.
 */

// Define the exact core commands you consider 100% safe to run without a prompt
const SAFE_CORE_COMMANDS = new Set([
  'application:toggle-left-area',
  'filebrowser:refresh'
  // add other safe ones here
]);

export function addCommandLinks(app: JupyterFrontEnd): void {
  document.addEventListener('click', event => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    if (!(event.target instanceof Element)) {
      return;
    }

    const link = event.target.closest<HTMLAnchorElement>('a[href]');
    const href = link?.getAttribute('href');
    const commandPrefix = '#fornax-command:';

    if (!href?.startsWith(commandPrefix)) {
      return;
    }

    const commandId = href.slice(commandPrefix.length);

    if (!app.commands.hasCommand(commandId)) {
      console.warn(
        `Command link failed: Command '${commandId}' is not registered.`
      );
      return;
    }

    // Stop the default anchor jump immediately
    event.preventDefault();
    event.stopPropagation();

    // 1 & 2: Check if the command is in our safe zones
    const isFornaxCommand = commandId.startsWith('fornax:'); // Assuming your commands are namespaced
    const isSafeCoreCommand = SAFE_CORE_COMMANDS.has(commandId);

    if (isFornaxCommand || isSafeCoreCommand) {
      // Safe to execute blindly
      void app.commands.execute(commandId);
      return;
    }

    // 3: The Fallback Prompt for "others sometimes"
    // The command exists, but it's not explicitly whitelisted.
    // Ask the user for consent to prevent drive-by execution from untrusted markdown.
    void showDialog({
      title: 'Permission Requested',
      body: `A link in this document is attempting to run a system command: "${commandId}". Do you want to allow this?`,
      buttons: [
        Dialog.cancelButton({ label: 'Cancel' }),
        Dialog.warnButton({ label: 'Execute Command' }) // warnButton makes it red to ensure they pay attention
      ]
    }).then(result => {
      if (result.button.accept) {
        void app.commands.execute(commandId);
      } else {
        console.log(`User denied execution of command: ${commandId}`);
      }
    });
  });
}
// --------------------------------------------------- //

/**
 * Overrides the default save command to show a custom message for read-only notebooks
 */
export function overrideSaveCommand(
  app: JupyterFrontEnd,
  tracker: INotebookTracker
): void {
  const originalExecute = app.commands.execute.bind(app.commands);

  app.commands.execute = async (id: string, args: any) => {
    // Intercept the save command
    if (id === 'docmanager:save') {
      const currentWidget = tracker.currentWidget;

      // Use contentsModel.writable to check file-system permissions from the server
      const isWritable = currentWidget?.context?.contentsModel?.writable;

      // Check if a notebook is active AND if it is read-only
      if (currentWidget && isWritable === false) {
        await showDialog({
          title: 'Action Required: Read-Only Notebook',
          body: 'This notebook is read-only. Use "Save as…" instead, and save it in your home directory but not in ~/fornax-notebooks to avoid losing your changes.',
          buttons: [Dialog.okButton({ label: 'Understood' })]
        });

        // Return early to bypass the default JupyterLab save popup
        return;
      }
    }

    // For all other commands, proceed normally
    return originalExecute(id, args);
  };
}
