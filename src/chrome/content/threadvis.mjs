/* *********************************************************************************************************************
 * This file is part of ThreadVis.
 * https://threadvis.github.io
 *
 * ThreadVis started as part of Alexander C. Hubmann-Haidvogel's Master's Thesis titled
 * "ThreadVis for Thunderbird: A Thread Visualisation Extension for the Mozilla Thunderbird Email Client"
 * at Graz University of Technology, Austria. An electronic version of the thesis is available online at
 * https://ftp.isds.tugraz.at/pub/theses/ahubmann.pdf
 *
 * Copyright (C) 2005, 2006, 2007 Alexander C. Hubmann
 * Copyright (C) 2007, 2008, 2009,
 *               2010, 2011, 2013, 2018, 2019,
 *               2020, 2021, 2022, 2023, 2024, 2025, 2026 Alexander C. Hubmann-Haidvogel
 *
 * ThreadVis is free software: you can redistribute it and/or modify it under the terms of the
 * GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License,
 * or (at your option) any later version.
 *
 * ThreadVis is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY;
 * without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
 * See the GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License along with ThreadVis.
 * If not, see <http://www.gnu.org/licenses/>.
 *
 * Version: $Id$
 * *********************************************************************************************************************
 * Main JavaScript file.
 **********************************************************************************************************************/

const { MailUtils } = ChromeUtils.importESModule("resource:///modules/MailUtils.sys.mjs");
const { MailServices } = ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs");

import { Preferences } from "./utils/preferences.mjs";
import { Session } from "./utils/session.mjs";
import { Strings } from "./utils/strings.mjs";
import { Threader } from "./utils/threader.mjs";
import { Visualisation } from "./visualisation.mjs";

export class ThreadVis {

    static ADD_ON_ID = "{A23E4120-431F-4753-AE53-5D028C42CFDC}";

    /**
     * window reference, as this is a module and cannot directly reference "window"
     */
    #window;

    /**
     * Visualisation object
     */
    #visualisation;

    /**
     * method to open the add-ons's option page
     */
    #openOptionsPage;

    /**
     * Popup window reference
     */
    #popupWindow;

    /**
     * Legend window reference
     */
    #legendWindow;

    /**
     * current thread
     */
    #currentThread;

    /**
     * A MutationObserver connected to our box
     */
    #domMutationObserver;

    /**
     * A ResizeObserver to redraw the visualisation if its size changes
     * (e.g. resized message pane or the user dragged the height of the box)
     */
    #resizeObserver;

    /**
     * Timeout to delay redraw and storing the height after a resize
     */
    #resizeTimeout;

    /**
     * ResizeObserver on the message header, to switch the position in "auto" mode
     */
    #headerResizeObserver;

    /**
     * Timeout to delay switching the position
     */
    #positionTimeout;

    /**
     * Position currently in use ("right" or "below")
     */
    #currentPosition;

    /**
     * Listener for the session-wide hide/show switch
     */
    #sessionListener;

    /**
     * Last size the visualisation box had, used to ignore resize notifications without real change
     */
    #lastBoxSize = { width: 0, height: 0 };

    /**
     * Create a new ThreadVis instance
     *
     * @param window window to draw in
     * @param openOptionsPage function to open options page
     */
    constructor(window, openOptionsPage) {
        Object.seal(this);
        this.#window = window;
        this.#openOptionsPage = openOptionsPage;
        this.#domMutationObserver = new this.#window.MutationObserver(() => this.#positionBox());

        window.addEventListener("close", () => {
            if (this.#hasPopupVisualisation) {
                this.#popupWindow.close();
            }
            if (this.#legendWindow && !this.#legendWindow.closed) {
                this.#legendWindow.close();
            }
        }, false);

        // visualisation object
        this.#visualisation = new Visualisation(this, window);

        // create box object
        this.#createBox();

        this.#clearVisualisation();

        // init only for new window, not for popup
        if (!this.isPopupVisualisation) {
            Preferences.callback(Preferences.DISABLED_ACCOUNTS,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.DISABLED_FOLDERS,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.STATUSBAR,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.TIMELINE,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.TIMELINE_FONTSIZE,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.TIMESCALING,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.TIMESCALING_METHOD,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.TIMESCALING_MINTIMEDIFF,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.VIS_DOTSIZE,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.VIS_ARC_MINHEIGHT,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.VIS_ARC_RADIUS,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.VIS_ARC_DIFFERENCE,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.VIS_ARC_WIDTH,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.VIS_SPACING,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.VIS_MESSAGE_CIRCLES,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.VIS_COLOUR,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.VIS_COLOURS_BACKGROUND,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.VIS_COLOURS_BORDER,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.VIS_COLOURS_RECEIVED,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.VIS_COLOURS_SENT,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.VIS_COLOURS_CURRENT,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.VIS_HIGHLIGHT,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.VIS_OPACITY,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.VIS_ZOOM,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.GLODA_ENABLED,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.VIS_POSITION,
                (value) => {
                    this.#positionBox();
                    this.#preferenceChanged();
                });
            Preferences.callback(Preferences.VIS_LANES,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.VIS_SIBLING_GAP,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.VIS_ARC_COLOUR,
                (value) => this.#preferenceChanged());
            Preferences.callback(Preferences.VIS_AUTO_WIDTH,
                (value) => {
                    this.#positionBox();
                    this.#preferenceChanged();
                });
            Preferences.callback(Preferences.VIS_HEIGHT,
                (value) => this.#applyHeight());

            this.#observeResize();

            // global switch (status bar menu): hide/show in all windows until restart
            this.#sessionListener = (hidden) => {
                if (hidden) {
                    this.#visualisation.clearStack();
                    this.#deleteBox();
                } else {
                    this.#createBox();
                    this.#visualisation.changed = true;
                    this.onEndHeaders();
                }
            };
            Session.addListener(this.#sessionListener);
            if (Session.hidden) {
                this.#deleteBox();
            }

            if (!this.#isEnabledGloda) {
                this.#deleteBox();
            }

            // register for message selection
            this.#window.gMessageListeners?.push?.(this);

            // if message is already selected on startup, visualise it
            if (this.#window.gMessage) {
                this.onEndHeaders();
            }
        }

        // for a popup, draw initial visualisation
        if (this.isPopupVisualisation) {
            this.visualise(this.#window.opener.ThreadVis.currentThread, false, true);
        }

        // set initial status
        this.#setStatus(null, {});
    }

    onStartHeaders() {
        this.#deleteBox();
    }

    onEndHeaders() {
        if (this.#window.gMessage) {
            this.#setSelectedMessage(this.#window.gMessage, true);
            // make sure we correctly underline recipients (as header is re-drawn)
            this.#visualisation.recolourAuthors();
        }
    }

    get window() {
        return this.#window;
    }

    get visualisation() {
        return this.#visualisation;
    }

    /**
     * Callback function from extension. Called after mouse click in extension
     * Select message in mail view.
     * 
     * @param {ThreadVis.Message} message - The message to display
     */
    callback(message) {
        if (!this.#isEnabledGloda) {
            return;
        }

        // get the original nsIMsgDBHdr from the message. this may be null if it is not found
        // (i.e. index out-of-date or folder index (msf) corrupt).
        const msg = message.msgDbHdr;
        if (!msg) {
            this.#setStatus(null, {
                error : true,
                errorText : Strings.getString("error.messagenotfound")
            });
            return;
        }

        if (this.#currentThread.selected.message === message) {
            // no need to do anything if message is already selected and visualised
            return;
        }

        // we're only being attached to mailMessageTabs, so this should be easy ...
        this.#window.parent?.selectMessage?.(msg);

        // and, just in case we're not part of a 3-pane (e.g. open message in its own tab)
        this.#window.displayMessage?.(message.messageURI);
    }

    get currentThread() {
        return this.#currentThread;
    }

    /**
     * Check GloDa is enabled
     * 
     * @return {Boolean} - True if the gloda is enabled, false if not.
     */
    get #isEnabledGloda() {
        return Preferences.get(Preferences.GLODA_ENABLED);
    }

    /**
     * Check if current account is enabled in extension
     * 
     * @param {MsgFolder} folder - The folder to check
     * @return {Boolean} - True if the account is enabled, false if not.
     */
    #checkEnabledAccount(folder) {
        if (!folder) {
            return false;
        }

        const server = folder.server;
        const account = (Components.classes["@mozilla.org/messenger/account-manager;1"]
            .getService(Components.interfaces.nsIMsgAccountManager))
            .findAccountForServer(server);

        if (Preferences.get(Preferences.DISABLED_ACCOUNTS) !== ""
                && Preferences.get(Preferences.DISABLED_ACCOUNTS).indexOf(" " + account.key + " ") > -1) {
            return false;
        }
        return true;
    }

    /**
     * Check if current folder is enabled in extension
     * 
     * @param {MsgFolder} folder - The folder to check
     * @return {Boolean} - True if the folder is enabled, false if not.
     */
    #checkEnabledFolder(folder) {
        if (!folder) {
            return false;
        }

        // check if the folder's URI is valid
        if (!folder.URI) {
            return false;
        }

        if (Preferences.get(Preferences.DISABLED_FOLDERS) !== ""
                && Preferences.get(Preferences.DISABLED_FOLDERS).indexOf(" " + folder.URI + " ") > -1) {
            return false;
        }
        return true;
    }

    /**
     * Check if current account is enabled in extension
     * 
     * @param {MsgFolder} folder - The folder to check
     * @return {Boolean} - True if the folder/account is enabled, false if not.
     */
    #checkEnabledAccountOrFolder(folder) {
        return this.#checkEnabledAccount(folder) && this.#checkEnabledFolder(folder);
    }

    /**
     * Clear visualisation
     */
    #clearVisualisation() {
        if (!this.#isEnabledGloda) {
            return;
        }

        this.#visualisation.clearStack();

        // also clear popup
        if (this.#hasPopupVisualisation) {
            this.#popupWindow.ThreadVis.clearVisualisation();
        }

        // also clear legend
        if (this.#legendWindow && !this.#legendWindow.closed) {
            this.#legendWindow.clearLegend();
        }

        // also clear legend in opener
        if (this.#window.opener?.Threadvis?.legendWindow
            && !this.#window.opener.ThreadVis.legendWindow.closed) {
            this.#window.opener.ThreadVis.legendWindow.clearLegend();
        }
    }

    /**
     * Create threadvis XUL box
     */
    #createBox() {
        this.#window.document.getElementById("messageHeader")?.classList.add("threadvis");
        // if in main window, adapt header display
        if (!this.isPopupVisualisation) {
            this.#positionBox();
        }
    }

    /**
     * Position box in header.
     * Either as own row below all header rows, spanning the full width ("below", default),
     * or in the right column, from line 2 till the end ("right").
     */
    #positionBox() {
        // disconnect observer to avoid creating a feedback loop
        this.#domMutationObserver?.disconnect();
        const header = this.#window.document.getElementById("messageHeader");
        const box = this.#window.document.getElementById("ThreadVisHeaderBox");
        if (!header || !box) {
            return;
        }
        // get number of visible grid rows
        const rowCount = header.querySelectorAll(".message-header-row:not([hidden])").length;
        this.#currentPosition = this.#effectivePosition(header);
        if (this.#currentPosition === "right") {
            // ThreadVis goes from line 2 till the end
            header.classList.remove("threadvis-below");
            box.style.gridRowStart = "";
            box.style.gridRowEnd = rowCount + 1;
        } else {
            // ThreadVis gets its own row after the last header row
            header.classList.add("threadvis-below");
            box.style.gridRowStart = rowCount + 1;
            box.style.gridRowEnd = "";
        }
        this.#applyHeight();
        header.classList.add("threadvis");
        // add a mutation observer in case another add-on changes the headers as well (eg Compact Headers)
        // and re-position ourself in case of an attribute change to our dom element
        this.#domMutationObserver?.observe(header, { attributes: true });
    }

    /**
     * Get the position to use: the configured one, or for "auto" depending on the width of the header
     *
     * @param {Element} header - The message header element
     * @return {String} - "right" or "below"
     */
    #effectivePosition(header) {
        const position = Preferences.get(Preferences.VIS_POSITION);
        if (position === "right" || position === "below") {
            return position;
        }
        return header.clientWidth >= Preferences.get(Preferences.VIS_AUTO_WIDTH) ? "right" : "below";
    }

    /**
     * Apply the configured height to the box (only used if shown as own row below the headers)
     */
    #applyHeight() {
        const box = this.#window.document.getElementById("ThreadVisHeaderBox");
        if (!box) {
            return;
        }
        // remove a height set by dragging the resize handle, the preference is the source of truth
        box.style.height = "";
        box.style.setProperty("--threadvis-height", `${Preferences.get(Preferences.VIS_HEIGHT)}px`);
    }

    /**
     * Redraw the visualisation if the size of the box changes.
     * If the user resized the box via its resize handle, remember the new height.
     */
    #observeResize() {
        const box = this.#window.document.getElementById("ThreadVisHeaderBox");
        if (!box || !this.#window.ResizeObserver) {
            return;
        }
        this.#resizeObserver = new this.#window.ResizeObserver(() => {
            const rect = box.getBoundingClientRect();
            // ignore if hidden or no real change (e.g. sub-pixel layout jitter)
            if (rect.width === 0 || rect.height === 0
                || (Math.abs(rect.width - this.#lastBoxSize.width) < 2
                    && Math.abs(rect.height - this.#lastBoxSize.height) < 2)) {
                return;
            }
            const initial = this.#lastBoxSize.width === 0;
            this.#lastBoxSize = { width: rect.width, height: rect.height };
            if (initial) {
                return;
            }
            this.#window.clearTimeout(this.#resizeTimeout);
            this.#resizeTimeout = this.#window.setTimeout(() => {
                // height set via the resize handle (inline style) -> store as new preference
                if (box.style.height) {
                    const height = Math.round(parseFloat(box.style.height));
                    if (height > 0 && height !== Preferences.get(Preferences.VIS_HEIGHT)) {
                        Preferences.set(Preferences.VIS_HEIGHT, height);
                    }
                }
                if (this.#currentThread) {
                    this.#visualisation.visualise();
                }
            }, 250);
        });
        this.#resizeObserver.observe(box);

        // with position "auto", switch between right and below if the header width crosses the threshold
        const header = this.#window.document.getElementById("messageHeader");
        if (header) {
            this.#headerResizeObserver = new this.#window.ResizeObserver(() => {
                if (header.clientWidth === 0 || this.#effectivePosition(header) === this.#currentPosition) {
                    return;
                }
                this.#window.clearTimeout(this.#positionTimeout);
                this.#positionTimeout = this.#window.setTimeout(() => {
                    this.#positionBox();
                    if (this.#currentThread) {
                        this.#visualisation.visualise();
                    }
                }, 150);
            });
            this.#headerResizeObserver.observe(header);
        }
    }

    /**
     * Delete threadvis XUL box
     */
    #deleteBox() {
        this.#window.document.getElementById("messageHeader")?.classList.remove("threadvis");
        this.#domMutationObserver?.disconnect();
    }

    /**
     * Display legend popup
     */
    displayLegend() {
        this.#window.opener?.ThreadVis.displayLegend?.();

        if (this.#legendWindow && !this.#legendWindow.closed) {
            this.#legendWindow.displayLegend();
        }
    }

    /**
     * Display legend popup
     */
    displayLegendWindow() {
        if (this.#window.opener?.ThreadVis) {
            this.#window.opener.ThreadVis.displayLegendWindow();
            return;
        }

        if (this.#legendWindow && !this.#legendWindow?.closed) {
            this.#legendWindow.close();
            return;
        }

        this.#legendWindow = this.#window.openDialog(
            "chrome://threadvis/content/legend.xhtml",
            "ThreadVisLegend",
            "chrome=yes,resizable=no,alwaysRaised=yes,dependent=yes,dialog=yes");
    }

    /**
     * Display a popup window for the visualisation
     */
    displayVisualisationWindow() {
        if (this.#visualisation.disabled) {
            return;
        }

        if (this.#popupWindow && !this.#popupWindow.closed) {
            this.#popupWindow.focus();
            return;
        }

        this.#popupWindow = this.#window.openDialog(
            "chrome://threadvis/content/threadvispopup.xhtml",
            null,
            "chrome=yes,resizable=yes,alwaysRaised=yes,dependent=yes");

        this.#popupWindow.addEventListener("close",
            () => {
                this.visualise(this.#popupWindow.ThreadVis.currentThread, true);
                this.#popupWindow = null;
            },
            false);

        this.#deleteBox();
    }

    /**
     * Get legend object
     * 
     * @return {ThreadVis.Legend} - The legend object, null if it doesn't exist
     */
    get legend() {
        if (this.#popupWindow?.ThreadVis) {
            return this.#popupWindow.ThreadVis.visualisation.legend;
        } else {
            return this.#visualisation.legend;
        }
    }

    /**
     * Get popup visualisation
     * 
     * @return {DOMWindow} - The popup window, null if no popup exists
     */
    get #popupVisualisation() {
        if (this.#popupWindow && !this.#popupWindow.closed) {
            return this.#popupWindow;
        }
        return null;
    }

    /**
     * Check if a popup visualisation exists
     * 
     * @return {Boolean} - True if a popup exists, false if not
     */
    get #hasPopupVisualisation() {
        if (this.#popupWindow && !this.#popupWindow.closed) {
            return true;
        }
        return false;
    }

    /**
     * Check if this window is a popup
     * 
     * @return {Boolean} - True if this window is a popup, false if not
     */
    get isPopupVisualisation() {
        return this.#window.document.documentElement.id === "ThreadVisPopup";
    }

    /**
     * Preference changed
     */
    #preferenceChanged() {
        this.#visualisation.changed = true;

        if (this.#popupWindow?.ThreadVis) {
            this.#popupWindow.ThreadVis.visualisation.changed = true;
        }

        // re-trigger startup
        this.onEndHeaders();
    }

    /**
     * Called when a message is selected
     * Call visualisation with messageid to visualise
     * 
     * @param {nsIMsgDBHdr} message - message to display
     * @param {Boolean} force - True to force display of message
     */
    #setSelectedMessage(message, force) {
        if (Session.hidden && !this.isPopupVisualisation) {
            this.#deleteBox();
            this.#currentThread = undefined;
            return;
        }
        if (!this.#isEnabledGloda) {
            this.#visualisation.disabled = true;
            this.#visualisation.displayDisabled();
            this.#currentThread = undefined;
            this.#setStatus(null, {});
            return;
        }
        this.#setStatus(null, {});

        this.#visualisation.disabled = false;

        if (!this.#checkEnabledAccountOrFolder(message.folder)) {
            this.#visualisation.disabled = true;
            this.#visualisation.displayDisabled(true);
            this.#setStatus(null, {
                accountEnabled: this.#checkEnabledAccount(message.folder),
                folderEnabled: this.#checkEnabledFolder(message.folder)
            });
            return;
        }

        this.#visualiseMessage(message, force);
    }

    /**
     * Visualise a thread
     * 
     * @param {ThreadVis.Thread} thread - The thread to visualise
     * @param {Boolean} forceNoPopup - True to force visualisation in this window, even if popup still exists
     * @param {Boolean} forceTooManyMessages - True to force visualisation even if too many messages
     */
    visualise(thread, forceNoPopup, forceTooManyMessages) {
        const msg = thread.selected.message.msgDbHdr;
        if (!this.#isEnabledGloda || !this.#checkEnabledAccountOrFolder(msg.folder)) {
            return;
        }

        if (this.#hasPopupVisualisation && !this.isPopupVisualisation && !forceNoPopup) {
            this.#popupVisualisation.ThreadVis.visualise(thread, false, true);
            return;
        }

        const msgCount = thread.size;

        // if user wants to hide visualisation if it only consists of a single
        // message, do so, but not in popup visualisation
        if (msgCount === 1
                && Preferences.get(Preferences.VIS_HIDE_ON_SINGLE)
                && !this.isPopupVisualisation) {
            this.#visualisation.disabled = true;
            this.#visualisation.displayDisabled(true);
            this.#currentThread = undefined;
            return;
        }

        this.#createBox();
        this.#visualisation.disabled = false;
        this.#currentThread = thread;
        this.#visualisation.visualise(thread, forceTooManyMessages);
    }

    /**
     * Visualise a message. Find the container. Call visualise()
     * 
     * @param {nsIMsgDBHdr} message - The message to visualise
     * @param {Boolean} force - True to force the display of the visualisation
     */
    async #visualiseMessage(message, force) {
        if (this.#currentThread?.selected.id === message.messageId && !force) {
            return;
        }
        if (!this.#isEnabledGloda || !this.#checkEnabledAccountOrFolder(message.folder)) {
            return;
        }

        // check if message is in current thread
        if (this.#currentThread?.contains(message.messageId)) {
            this.#currentThread.select(message.messageId);
            this.visualise(this.#currentThread);
            return;
        }

        // get threaded view for the message
        try {
            const thread = await Threader.get(message);
            this.visualise(thread);
        } catch(error) {
            console.error("ThreadVis.visualise", error);
            // - message id not found, or
            // - container with id was dummy
            // this means the message was not indexed
            if (this.#popupWindow?.ThreadVis) {
                this.#popupWindow.ThreadVis.clearVisualisation();
            } else {
                this.#clearVisualisation();
                this.#deleteBox();
            }
            this.#setStatus(null, {
                error : true,
                errorText : Strings.getString("error.messagenotfound")
            });
        }
    }

    /**
     * Zoom function to call from user click
     */
    #zoomIn() {
        this.#visualisation.zoomIn();
    }

    /**
     * Zoom function to call from user click
     */
    #zoomOut() {
        this.#visualisation.zoomOut();
    }

    /**
     * Return the main messenger window by walking the parent chain
     *
     * @param window 
     * @returns a window which is the main messenger window, undefined if not found
     */
    #getMessenger(window) {
        if (window.location.href === "chrome://messenger/content/messenger.xhtml") {
            return window;
        }
        if (window.parent && window.parent !== window) {
            return this.#getMessenger(window.parent);
        }
        return undefined;
    }

    /**
     * Set the status text in the statusbar
     * 
     * @param text
     *            The text to display
     * @param info
     *            Data to display
     */
    #setStatus(text, info) {
        let window = this.#window;
        if (this.isPopupVisualisation) {
            window = this.#window.opener;
        }
        window = this.#getMessenger(window);
        if (!window) {
            return;
        }
        window.ThreadVis = this;
        let document = window.document;
        const elem = document.getElementById("ThreadVisStatusText");
        if (!elem) {
            // status bar not available (user disabled?)
            return;
        }
        if (text) {
            elem.label = text;
        } else {
            elem.label = elem.getAttribute("defaultlabel");
        }
        let error = false;
        let errorText = null;
        let disabledGloda = !this.#isEnabledGloda;
        let disabledAccount = false;
        let disabledFolder = false;
        if (typeof (info) !== "undefined") {
            if (typeof (info.error) !== "undefined") {
                error = info.error;
            }
            if (typeof (info.errorText) !== "undefined") {
                errorText = info.errorText;
            }
            if (typeof (info.glodaEnabled) !== "undefined") {
                disabledGloda = !info.glodaEnabled;
            }
            if (typeof (info.folderEnabled) !== "undefined") {
                disabledFolder = !info.folderEnabled;
            }
            if (typeof (info.accountEnabled) !== "undefined") {
                disabledAccount = !info.accountEnabled;
            }
            document.getElementById("ThreadVisStatusTooltipDisabled").hidden = true;
            if (error && errorText) {
                while (document.getElementById("ThreadVisStatusTooltipError").firstChild) {
                    document.getElementById("ThreadVisStatusTooltipError")
                        .removeChild(document.getElementById("ThreadVisStatusTooltipError").firstChild);
                }
                document.getElementById("ThreadVisStatusTooltipError").hidden = false;
                document.getElementById("ThreadVisStatusTooltipError").appendChild(document.createTextNode(errorText));
            } else {
                document.getElementById("ThreadVisStatusTooltipError").hidden = true;
            }
            // display message for disabled Gloda
            if (disabledGloda) {
                document.getElementById("ThreadVisStatusTooltipGlodaDisabled").hidden = false;
            } else {
                document.getElementById("ThreadVisStatusTooltipGlodaDisabled").hidden = true;
            }
            // display message for disabled account
            if (!disabledGloda && disabledAccount) {
                document.getElementById("ThreadVisStatusTooltipAccountDisabled").hidden = false;
            } else {
                document.getElementById("ThreadVisStatusTooltipAccountDisabled").hidden = true;
            }
            // display message for disabled folder
            if (!disabledGloda && !disabledAccount && disabledFolder) {
                document.getElementById("ThreadVisStatusTooltipFolderDisabled").hidden = false;
            } else {
                document.getElementById("ThreadVisStatusTooltipFolderDisabled").hidden = true;
            }

            // set checked attributes for account
            document.getElementById("ThreadVisStatusMenuEnableAccount").toggleAttribute("checked", !disabledAccount);
            document.getElementById("ThreadVisStatusMenuDisableAccount").toggleAttribute("checked", disabledAccount);

            // set checked attributes for folder
            document.getElementById("ThreadVisStatusMenuEnableFolder").toggleAttribute("checked", !disabledFolder);
            document.getElementById("ThreadVisStatusMenuDisableFolder").toggleAttribute("checked", disabledFolder);

            // enable/disable account settings
            document.getElementById("ThreadVisStatusMenuEnableAccount").disabled = disabledGloda;
            document.getElementById("ThreadVisStatusMenuDisableAccount").disabled = disabledGloda;

            // enable/disable folder settings
            document.getElementById("ThreadVisStatusMenuEnableFolder").disabled = disabledGloda || disabledAccount;
            document.getElementById("ThreadVisStatusMenuDisableFolder").disabled = disabledGloda || disabledAccount;

            if (error) {
                document.getElementById("ThreadVisStatusText").setAttribute("image", "chrome://threadvis/content/images/statusbar-error.png");
                document.getElementById("ThreadVisStatusBarPanel").setAttribute("class", "statusbarpanel");
            } else if (disabledGloda || disabledAccount || disabledFolder) {
                document.getElementById("ThreadVisStatusBarPanel").setAttribute("class", "statusbarpanel disabled");
                document.getElementById("ThreadVisStatusText").setAttribute("image", "chrome://threadvis/content/images/statusbar-disabled.png");
            } else {
                document.getElementById("ThreadVisStatusText").setAttribute("image", "chrome://threadvis/content/images/statusbar.png");
                document.getElementById("ThreadVisStatusBarPanel").setAttribute("class", "statusbarpanel");
            }
        }
    }

    /**
     * Disable for current folder
     */
    disableCurrentFolder() {
        // get folder of currently displayed message
        const folder = this.#currentThread.selected.message.msgDbHdr.folder;
        if (folder && folder.URI) {
            let folderSetting = Preferences.get(Preferences.DISABLED_FOLDERS);

            folderSetting = folderSetting + " " + folder.URI + " ";

            Preferences.set(
                Preferences.DISABLED_FOLDERS,
                folderSetting,
                Preferences.PREF_STRING);
        }
    }

    /**
     * Enable for current folder
     */
    enableCurrentFolder() {
        // get folder of currently displayed message
        const folder = this.#currentThread.selected.message.msgDbHdr.folder;
        if (folder && folder.URI) {
            let folderSetting = Preferences.get(Preferences.DISABLED_FOLDERS);

            const index = folderSetting.indexOf(" " + folder.URI + " ");
            folderSetting = folderSetting.substring(0, index) + folderSetting.substring(index + folder.URI.length + 2);

            Preferences.set(
                Preferences.DISABLED_FOLDERS,
                folderSetting,
                Preferences.PREF_STRING);
        }
    }

    /**
     * Enable for current account
     */
    enableCurrentAccount() {
        // get folder of currently displayed message
        const folder = this.#currentThread?.selected.message.msgDbHdr.folder;
        if (folder) {
            const server = folder.server;
            const account = (Components.classes["@mozilla.org/messenger/account-manager;1"]
                .getService(Components.interfaces.nsIMsgAccountManager))
                .findAccountForServer(server);

            let accountSetting = Preferences.get(Preferences.DISABLED_ACCOUNTS);

            const index = accountSetting.indexOf(" " + account.key + " ");
            accountSetting = accountSetting.substring(0, index) + accountSetting.substring(index + account.key.length + 2);

            Preferences.set(
                Preferences.DISABLED_ACCOUNTS,
                accountSetting,
                Preferences.PREF_STRING);
        }
    }

    /**
     * Disable for current account
     */
    disableCurrentAccount() {
        // get folder of currently displayed message
        const folder = this.#currentThread?.selected.message.msgDbHdr.folder;
        if (folder) {
            const server = folder.server;
            const account = (Components.classes["@mozilla.org/messenger/account-manager;1"]
                .getService(Components.interfaces.nsIMsgAccountManager))
                .findAccountForServer(server);

            let accountSetting = Preferences.get(Preferences.DISABLED_ACCOUNTS);

            accountSetting = accountSetting + " " + account.key + " ";

            Preferences.set(
                Preferences.DISABLED_ACCOUNTS,
                accountSetting,
                Preferences.PREF_STRING);
        }
    }

    /**
     * Open a message in a new tab or window
     * 
     * @param {} msg - The message to open
     */
    openNewMessage(msg) {
        MailUtils.displayMessage(msg);
    }

    /**
     * Toggle the view "branches below each other"
     */
    toggleLanes() {
        Preferences.set(Preferences.VIS_LANES, !Preferences.get(Preferences.VIS_LANES));
    }

    /**
     * Is the view "branches below each other" enabled?
     *
     * @return {Boolean}
     */
    get lanesEnabled() {
        return Preferences.get(Preferences.VIS_LANES);
    }

    /**
     * Open the context menu for a single message of the visualisation
     *
     * @param {ThreadVis.Message} message - The message (undefined for a missing message)
     * @param {MouseEvent} event - The contextmenu event (used for positioning)
     * @param {Window} targetWindow - The window the visualisation is drawn in (main or popup window)
     */
    openMessageContextMenu(message, event, targetWindow) {
        const doc = targetWindow.document;
        const popupset = doc.getElementById("ThreadVisPopUpTooltips");
        if (!popupset) {
            return;
        }
        doc.getElementById("ThreadVisMessagePopUp")?.remove();
        const popup = doc.createXULElement("menupopup");
        popup.id = "ThreadVisMessagePopUp";
        popup.addEventListener("popuphidden", () => popup.remove());

        const hdr = message?.msgDbHdr;
        const addItem = (key, action, disabled = false) => {
            const item = doc.createXULElement("menuitem");
            item.setAttribute("label", Strings.getString(key));
            if (disabled) {
                item.setAttribute("disabled", "true");
            }
            item.addEventListener("command", () => {
                try {
                    action();
                } catch (e) {
                    console.error("ThreadVis: context menu action failed", e);
                }
            });
            popup.appendChild(item);
        };
        const addSeparator = () => popup.appendChild(doc.createXULElement("menuseparator"));

        if (!hdr) {
            addItem("menu.missing", () => {}, true);
        } else {
            addItem("menu.opentab", () => this.#openMessageInTab(hdr));
            addItem("menu.openwindow", () => (MailUtils.openMessageInNewWindow
                ? MailUtils.openMessageInNewWindow(hdr)
                : this.openNewMessage(hdr)));
            addSeparator();
            addItem("menu.reply", () => this.#composeFor(hdr, Ci.nsIMsgCompType.ReplyToSender));
            addItem("menu.replyall", () => this.#composeFor(hdr, Ci.nsIMsgCompType.ReplyAll));
            addItem("menu.forward", () => this.#composeFor(hdr, Ci.nsIMsgCompType.ForwardInline));
            addSeparator();
            addItem("menu.gotofolder", () => MailUtils.displayMessageInFolderTab(hdr));
            addItem(hdr.isRead ? "menu.markunread" : "menu.markread",
                () => hdr.folder.markMessagesRead([hdr], !hdr.isRead));
            addItem(hdr.isFlagged ? "menu.unflag" : "menu.flag",
                () => hdr.folder.markMessagesFlagged([hdr], !hdr.isFlagged));
            addSeparator();
            addItem("menu.copymessageid", () => Cc["@mozilla.org/widget/clipboardhelper;1"]
                .getService(Ci.nsIClipboardHelper).copyString(`<${hdr.messageId}>`));
        }

        popupset.appendChild(popup);
        popup.openPopupAtScreen(event.screenX, event.screenY, true);
    }

    /**
     * Open a message in a new tab
     *
     * @param {nsIMsgDBHdr} hdr - The message header
     */
    #openMessageInTab(hdr) {
        const tabmail = this.#window.top.document.getElementById("tabmail");
        if (tabmail) {
            tabmail.openTab("mailMessageTab", {
                messageURI: hdr.folder.getUriForMsg(hdr),
                background: false
            });
        } else {
            MailUtils.displayMessage(hdr);
        }
    }

    /**
     * Open a compose window (reply, reply all, forward) for a message
     *
     * @param {nsIMsgDBHdr} hdr - The message header
     * @param {nsIMsgCompType} type - The compose type
     */
    #composeFor(hdr, type) {
        const [identity] = MailUtils.getIdentityForHeader(hdr);
        MailServices.compose.OpenComposeWindow(
            null,
            hdr,
            hdr.folder.getUriForMsg(hdr),
            type,
            Ci.nsIMsgCompFormat.Default,
            identity,
            null,
            null
        );
    }

    /**
     * Shutdown, unregister all observers
     */
    shutdown() {
        this.#window.gMessageListeners = this.#window.gMessageListeners.filter((item) => item !== this);
        this.#domMutationObserver.disconnect();
        this.#resizeObserver?.disconnect();
        this.#headerResizeObserver?.disconnect();
        if (this.#sessionListener) {
            Session.removeListener(this.#sessionListener);
        }
        this.#window.clearTimeout(this.#resizeTimeout);
        this.#window.clearTimeout(this.#positionTimeout);
    }
}