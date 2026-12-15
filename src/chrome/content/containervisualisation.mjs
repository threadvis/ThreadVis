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
 * JavaScript file to visualise message in threadvis
 **********************************************************************************************************************/

import { Preferences } from "./utils/preferences.mjs";
import { Strings } from "./utils/strings.mjs";
import { formatDate, formatTimeDifference } from "./utils/date.mjs";

export class ContainerVisualisation {

    /**
     * Main object
     */
    #threadvis;

    /**
     * The XUL/DOM document the visualisation is drawn on
     */
    #document;

    /**
     * XUL stack on which container gets drawn
     */
    #stack;

    /**
     * the container which gets visualised
     */
    #container;

    /**
     * colour of container
     */
    #colour;

    /**
     * colour of highlight
     */
    #colourHighlight;

    /**
     * left position of container in px
     */
    #left;

    /**
     * top position of container in px
     */
    #top;

    /**
     * is container selected (boolean)
     */
    #selected;

    /**
     * size of the dot to draw in px
     */
    #dotSize;

    /**
     * resize multiplicator
     */
    #resize;

    /**
     * should we draw a circle around the dot to mark it as selected (boolean)
     */
    #isCircle;

    /**
     * the spacing between two messages in px
     */
    #spacing;

    /**
     * the opacity of the item
     */
    #opacity;

    /**
     * if true, draw circle, else draw square
     */
    #messageCircles;

    /**
     * Style of container (default === full)
     */
    #style = "full";

    /**
     * XUL element for circle
     */
    #circle;

    /**
     * XUL element for click element
     */
    #click;

    /**
     * XUL element for actual dot
     */
    #dot;

    /**
     * XUL element for tooltip showing message preview
     */
    #tooltip;

    /**
     * Constructor for visualisation class
     * 
     * @constructor
     * @param {ThreadVis} threadvis - Main element
     * @param {DOMElement} document - The document this visualisation is drawn in
     * @param {DOMElement} stack - The stack on which to draw
     * @param {ThreadVis.Container} container - The container to visualise
     * @param {String} colour - The colour for the container
     * @param {Number} left - The left position
     * @param {Number} top - The top position
     * @param {Boolean} selected - True if the message is selected
     * @param {Number} resize - The resize parameter
     * @param {Boolean} circle - True to draw a circle
     * @param {Number} opacity - The opacity
     * @return {ThreadVis.ContainerVisualisation} - A new container visualisation
     */
    constructor(threadvis, document, stack, container, colour, left, top, selected, resize,
            circle, opacity) {
        Object.seal(this);

        this.#dotSize = Preferences.get(Preferences.VIS_DOTSIZE);
        this.#spacing = Preferences.get(Preferences.VIS_SPACING);
        this.#messageCircles = Preferences.get(Preferences.VIS_MESSAGE_CIRCLES);
        this.#colourHighlight = Preferences.get(Preferences.VIS_COLOURS_CURRENT);

        this.#threadvis = threadvis;
        this.#document = document;
        this.#stack = stack;
        this.#container = container;
        this.#colour = colour;
        this.#left = left;
        this.#top = top;
        this.#selected = selected;
        this.#resize = resize;
        this.#isCircle = circle;
        this.#opacity = opacity;

        // calculate style
        // full === received message
        // half === sent message
        // dummy === unknown message
        if (this.#container.message) {
            if (this.#container.isSent) {
                this.#style = "half";
            }
        } else {
            this.#style = "dummy";
        }

        this.#drawDot();

        this.#drawCircle();
        if (!(this.#selected && this.#isCircle)) {
            this.#hideCircle();
        } else {
            this.#showCircle();
        }

        this.#drawClick();

        this.#createToolTip();
    }

    /**
     * Create tooltip for container containing information about container.
     * Just create stub menu
     */
    #createToolTip() {
        const tooltip = this.#document.createXULElement("tooltip");
        tooltip.setAttribute("orient", "vertical");
        tooltip.setAttribute("id", `ThreadVis_${this.#left}`);

        this.#tooltip = tooltip;
        tooltip.addEventListener("popupshowing", () => this.#getToolTip(), true);

        const popupset = this.#document.getElementById("ThreadVisPopUpTooltips");
        popupset.appendChild(tooltip);
    }

    /**
     * Fill tooltip for container containing information about container
     */
    #getToolTip() {
        if (this.#tooltip.rendered) {
            return;
        }

        if (this.#container.message) {
            // if container container message, view details
            const authorLabel = this.#document.createXULElement("label");
            const authorText = this.#document.createXULElement("label");
            const author = this.#document.createXULElement("hbox");
            author.appendChild(authorLabel);
            author.appendChild(authorText);
            authorLabel.setAttribute("value", Strings.getString("tooltip.from"));
            authorLabel.style.fontWeight = "bold";
            authorText.setAttribute("value", this.#container.message.from);

            const dateLabel = this.#document.createXULElement("label");
            const dateText = this.#document.createXULElement("label");
            const date = this.#document.createXULElement("hbox");
            date.appendChild(dateLabel);
            date.appendChild(dateText);
            dateLabel.setAttribute("value", Strings.getString("tooltip.date"));
            dateLabel.style.fontWeight = "bold";
            dateText.setAttribute("value", formatDate(this.#container.message.date)
                + " \u00b7 " + ContainerVisualisation.#relativeTime(this.#container.message.date));

            const subjectLabel = this.#document.createXULElement("label");
            const subjectText = this.#document.createXULElement("label");
            const subject = this.#document.createXULElement("hbox");
            subject.appendChild(subjectLabel);
            subject.appendChild(subjectText);
            subjectLabel.setAttribute("value", Strings.getString("tooltip.subject"));
            subjectLabel.style.fontWeight = "bold";
            subjectText.setAttribute("value", this.#container.message.subject);

            const folderLabel = this.#document.createXULElement("label");
            const folderText = this.#document.createXULElement("label");
            const folder = this.#document.createXULElement("hbox");
            folder.appendChild(folderLabel);
            folder.appendChild(folderText);
            folderLabel.setAttribute("value", Strings.getString("tooltip.folder"));
            folderLabel.style.fontWeight = "bold";
            const folderInfo = this.#container.message.folderInfo;
            folderText.setAttribute("value", folderInfo.account
                ? `${folderInfo.name} (${folderInfo.account})`
                : folderInfo.name);

            const body = this.#document.createXULElement("description");
            const bodyText = this.#document.createTextNode(ContainerVisualisation.#previewText(this.#container.message.body));
            body.appendChild(bodyText);
            body.style.maxWidth = "40em";

            this.#tooltip.appendChild(author);
            this.#tooltip.appendChild(date);
            for (const row of this.#getExtraToolTipRows()) {
                this.#tooltip.appendChild(row);
            }
            this.#tooltip.appendChild(subject);
            this.#tooltip.appendChild(folder);
            this.#tooltip.appendChild(this.#document.createXULElement("separator"));
            this.#tooltip.appendChild(body);
        } else {
            // otherwise we display info about missing message
            const desc1 = this.#document.createXULElement("description");
            const desc2 = this.#document.createXULElement("description");
            desc1.setAttribute("value", Strings.getString("tooltip.missingmessage"));
            desc2.setAttribute("value", Strings.getString("tooltip.missingmessagedetail"));
            this.#tooltip.appendChild(desc1);
            this.#tooltip.appendChild(desc2);
        }
        this.#tooltip.rendered = true;
    }

    /**
     * Create a label row for the tooltip
     *
     * @param {String} labelKey - String key of the label
     * @param {String} value - The value
     * @return {XULElement} - The row
     */
    #toolTipRow(labelKey, value) {
        const label = this.#document.createXULElement("label");
        const text = this.#document.createXULElement("label");
        const row = this.#document.createXULElement("hbox");
        label.setAttribute("value", Strings.getString(labelKey));
        label.style.fontWeight = "bold";
        text.setAttribute("value", value);
        row.appendChild(label);
        row.appendChild(text);
        return row;
    }

    /**
     * Additional tooltip rows: reply-to, number of replies, status flags
     *
     * @return {Array<XULElement>} - The rows
     */
    #getExtraToolTipRows() {
        const rows = [];
        const container = this.#container.container;
        const message = this.#container.message;

        // find the nearest ancestor that is a real message
        let parent = container.parent;
        while (parent && !parent.message) {
            parent = parent.parent;
        }
        if (parent?.message) {
            const gap = formatTimeDifference(message.date - parent.message.date).toolTip;
            rows.push(this.#toolTipRow("tooltip.replyto",
                `${parent.message.from} (${formatDate(parent.message.date)})` + (gap ? ` \u00b7 +${gap}` : "")));
        }

        const replies = container.children.filter((child) => child.message
            && (() => {
                // direct reply: nearest real-message ancestor is this container
                let p = child.parent;
                while (p && !p.message) {
                    p = p.parent;
                }
                return p === container;
            })()).length;
        if (replies > 0) {
            rows.push(this.#toolTipRow("tooltip.replies", `${replies}`));
        }

        const hdr = message.msgDbHdr;
        if (hdr) {
            const status = [];
            if (!hdr.isRead) {
                status.push(Strings.getString("tooltip.status.unread"));
            }
            if (hdr.flags & Ci.nsMsgMessageFlags.Replied) {
                status.push(Strings.getString("tooltip.status.replied"));
            }
            if (hdr.isFlagged) {
                status.push(Strings.getString("tooltip.status.flagged"));
            }
            if (hdr.flags & Ci.nsMsgMessageFlags.Attachment) {
                status.push(Strings.getString("tooltip.status.attachment"));
            }
            if (status.length > 0) {
                rows.push(this.#toolTipRow("tooltip.status", status.join(", ")));
            }
        }
        return rows;
    }

    /**
     * Shorten the body for the preview: drop quoted lines and empty lines, limit length
     *
     * @param {String} body - The indexed body text
     * @return {String} - The preview text
     */
    static #previewText(body) {
        if (!body) {
            return "";
        }
        const lines = body.split(/\r?\n/)
            .map((line) => line.trim())
            .filter((line) => line !== "" && !line.startsWith(">"));
        let text = lines.join(" ");
        if (text.length > 400) {
            text = text.substring(0, 400).replace(/\s+\S*$/, "") + " \u2026";
        }
        return text;
    }

    /**
     * Format a date relative to now, e.g. "vor 3 Tagen"
     *
     * @param {Date} date - The date
     * @return {String} - The relative time
     */
    static #relativeTime(date) {
        const formatter = new Intl.RelativeTimeFormat(Services.locale.appLocaleAsBCP47, { numeric: "auto" });
        const seconds = (date.getTime() - Date.now()) / 1000;
        const units = [["year", 31536000], ["month", 2592000], ["week", 604800], ["day", 86400],
            ["hour", 3600], ["minute", 60]];
        for (const [unit, size] of units) {
            if (Math.abs(seconds) >= size) {
                return formatter.format(Math.round(seconds / size), unit);
            }
        }
        return formatter.format(0, "minute");
    }

    /**
     * Draw circle around container if container is selected
     */
    #drawCircle() {
        if (!this.#circle) {
            this.#circle = this.#document.createXULElement("box");
            this.#circle.style.position = "relative";
        }

        this.#visualiseCircle();

        this.#stack.appendChild(this.#circle);
    }

    /**
     * Draw container around dot to catch click events and show tooltip
     */
    #drawClick() {
        if (!this.#click) {
            this.#click = this.#document.createXULElement("box");
            this.#click.style.position = "relative";
        }

        this.#visualiseClick();

        this.#click.container = this.#container;
        this.#click.setAttribute("tooltip", `ThreadVis_${this.#left}`);

        this.#stack.appendChild(this.#click);
        this.#click.addEventListener("click", (event) => this.#onMouseClick(event), true);
        this.#click.addEventListener("contextmenu", (event) => this.#onContextMenu(event), true);
        // highlight the reply path (ancestors and descendants) of the hovered message
        this.#click.addEventListener("mouseenter",
            () => this.#threadvis.visualisation?.highlightRelated(this.#container.container));
        this.#click.addEventListener("mouseleave",
            () => this.#threadvis.visualisation?.highlightRelated(null));

        // prevent mousedown event from bubbling to box object
        // prevent dragging of visualisation by clicking on message
        this.#click.addEventListener("mousedown", (event) => event.stopPropagation(), true);
    }

    /**
     * Draw dot for container
     */
    #drawDot() {
        this.#dot = this.#document.createXULElement("box");
        this.#dot.style.position = "relative";

        this.#visualiseDot();

        this.#stack.appendChild(this.#dot);
    }

    /**
     * Hide circle
     */
    #hideCircle() {
        this.#circle.hidden = true;
    }

    /**
     * Mouse click event handler Display message user clicked on
     * 
     * @param {DOMEvent} event - The mouse event
     */
    #onMouseClick(event) {
        // only react to left mouse click
        if (event.button !== 0) {
            return;
        }

        // check for double click
        let elem = this.#threadvis;
        if (elem.isPopupVisualisation) {
            elem = this.#threadvis.window.opener.ThreadVis;
        }
        if (event.detail > 1) {
            elem.openNewMessage(this.#container.message.msgDbHdr);
        } else {
            if (this.#container.message) {
                // check to see if this visualisation is in the popup window
                // if so, call functions in opener
                elem.callback(this.#container.message);
            }
        }
    }

    /**
     * Mark this message as related to the hovered message (or not)
     *
     * @param {Boolean} related - True if related
     */
    setRelated(related) {
        for (const elem of [this.#dot, this.#circle, this.#click]) {
            elem?.classList.toggle("tv-related", related);
        }
    }

    /**
     * Mark this message as waiting for an answer from the user
     *
     * @param {Boolean} waiting - True if waiting
     */
    setWaiting(waiting) {
        this.#dot?.classList.toggle("tv-waiting", waiting);
    }

    /**
     * Context menu event handler: show the message context menu instead of the general one
     *
     * @param {MouseEvent} event - The contextmenu event
     */
    #onContextMenu(event) {
        event.preventDefault();
        event.stopPropagation();
        let elem = this.#threadvis;
        if (elem.isPopupVisualisation) {
            elem = this.#threadvis.window.opener.ThreadVis;
        }
        elem.openMessageContextMenu(this.#container.message, event, this.#threadvis.window);
    }

    /**
     * Re-Draw all elements
     * 
     * @param {Number} resize - The resize parameter
     * @param {Number} left - The left position
     * @param {Number} top - The top position
     * @param {Boolean} selected - True if container is selected
     * @param {String} colour - The colour
     * @param {Number} opacity - The opacity
     */
    redraw(resize, left, top, selected, colour, opacity) {
        this.#resize = resize;
        this.#left = left;
        this.#top = top;
        this.#selected = selected;
        this.#colour = colour;
        this.#opacity = opacity;

        this.#redrawDot();
        this.#redrawCircle();
        if (!(this.#selected && this.#isCircle)) {
            this.#hideCircle();
        } else {
            this.#showCircle();
        }

        this.#redrawClick();
    }

    /**
     * Re-Draw circle around container if container is selected
     */
    #redrawCircle() {
        this.#visualiseCircle();
    }

    /**
     * Re-Draw container around dot to catch click events and show tooltip
     */
    #redrawClick() {
        this.#visualiseClick();
    }

    /**
     * Re-Draw dot for container
     */
    #redrawDot() {
        this.#visualiseDot();
    }

    /**
     * Show circle
     */
    #showCircle() {
        this.#circle.hidden = false;
    }

    /**
     * Visualise circle around container if container is selected
     */
    #visualiseCircle() {
        const posTop = ((this.#top - (this.#dotSize / 2)) * this.#resize);
        const posLeft = ((this.#left - (this.#dotSize / 2)) * this.#resize);
        const posHeight = this.#dotSize * this.#resize;
        const posWidth = this.#dotSize * this.#resize;
        const shadowSpreadSize = this.#dotSize * 1/6 * this.#resize;
        const shadowBlurSize = this.#dotSize * 1/3 * this.#resize;

        this.#circle.style.top = `${posTop}px`;
        this.#circle.style.left = `${posLeft}px`;
        this.#circle.style.width = `${posWidth}px`;
        this.#circle.style.height = `${posHeight}px`;
        this.#circle.style.boxShadow = `0px 0px ${shadowBlurSize}px ${shadowSpreadSize}px ${this.#colourHighlight}`;
        if (this.#messageCircles) {
            this.#circle.style.borderRadius = posWidth + "px";
        } else {
            this.#circle.style.borderRadius = "";
        }
    }

    /**
     * Visualise container around dot to catch click events and show tooltip
     */
    #visualiseClick() {
        const posTop = ((this.#top - (this.#spacing / 2)) * this.#resize);
        const posLeft = ((this.#left - this.#spacing / 2) * this.#resize);
        const posHeight = (this.#spacing * this.#resize);
        const posWidth = (this.#spacing * this.#resize);

        this.#click.style.top = `${posTop}px`;
        this.#click.style.left = `${posLeft}px`;
        this.#click.style.width = `${posWidth}px`;
        this.#click.style.height = `${posHeight}px`;

        if (this.#style === "dummy") {
            this.#click.style.cursor = "default";
        } else {
            this.#click.style.cursor = "pointer";
        }
        this.#click.style.zIndex = "2";
    }

    /**
     * Draw dot for container
     */
    #visualiseDot() {
        const posTop = ((this.#top - (this.#dotSize / 2)) * this.#resize);
        const posLeft = ((this.#left - (this.#dotSize / 2)) * this.#resize);
        const posHeight = (this.#dotSize * this.#resize);
        const posWidth = (this.#dotSize * this.#resize);
        let styleBackground = "";
        let styleBorder = "";
        const styleOpacity = this.#opacity;
        if (this.#style !== "half") {
            styleBackground = this.#colour;
        } else {
            styleBorder = `${this.#dotSize / 4 * this.#resize}px solid ${this.#colour}`;
        }

        this.#dot.style.top = `${posTop}px`;
        this.#dot.style.left = `${posLeft}px`;
        this.#dot.style.width = `${posWidth}px`;
        this.#dot.style.height = `${posHeight}px`;
        this.#dot.style.background = styleBackground;
        this.#dot.style.border = styleBorder;
        this.#dot.style.opacity = styleOpacity;

        if (this.#style !== "dummy") {
            if (this.#messageCircles) {
                this.#dot.style.borderRadius = `${posWidth}px`;
            } else {
                this.#dot.style.borderRadius = "";
            }
        } else {
            this.#dot.style.borderRadius = "";
            this.#dot.style.MozBorderRadius = "";
        }
        this.#dot.style.cursor = "default";
    }
}