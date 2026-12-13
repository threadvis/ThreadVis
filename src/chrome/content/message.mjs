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
 * Wrap email message
 **********************************************************************************************************************/

import { Preferences } from "./utils/preferences.mjs";
import { References } from "./utils/references.mjs";
import { SentMailIdentities }  from "./utils/sentmailidentities.mjs";

const { MailServices } = ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs");

/**
 * Resolve a folder URI to human-readable folder information.
 *
 * Uses the folder lookup service to get the localised folder names (e.g. "Posteingang" instead of "INBOX") and
 * the account name. Falls back to parsing the URI if the folder cannot be found (e.g. stale gloda data).
 *
 * @param {String} uri - The folder URI
 * @return {Object} - { uri, name, account }
 */
const resolveFolderInfo = (uri) => {
    if (!uri) {
        return { uri: "", name: "", account: "" };
    }
    try {
        const folder = MailServices.folderLookup.getFolderForURL(uri);
        if (folder) {
            const names = [];
            for (let current = folder; current && !current.isServer; current = current.parent) {
                // some account types (e.g. Exchange) may return an empty prettyName
                const name = current.prettyName || current.localizedName || current.name;
                if (name) {
                    names.unshift(name);
                }
            }
            if (names.length > 0) {
                return {
                    uri,
                    name: names.join("/"),
                    account: folder.server?.prettyName ?? ""
                };
            }
        }
    } catch (e) {
        // fall through to URI parsing
    }
    return { uri, name: folderNameFromURI(uri), account: "" };
};

/**
 * Extract the folder path from a folder URI,
 * e.g. "imap://user@server/INBOX/Projects" -> "INBOX/Projects"
 *
 * @param {String} uri - The folder URI
 * @return {String} - The folder path, or the URI itself if it cannot be parsed
 */
const folderNameFromURI = (uri) => {
    try {
        const path = new URL(uri).pathname.replace(/^\//, "");
        try {
            return decodeURIComponent(path) || uri;
        } catch (e) {
            // invalid percent-encoding, use raw path
            return path || uri;
        }
    } catch (e) {
        return uri;
    }
};

export class Message {
    /**
     * {GlodaMessage} object
     */
    #glodaMessage;

    /**
     * Cached folder information, see folderInfo
     */
    #folderInfo;

    /**
     * Constructor
     * 
     * @constructor
     * @param {GlodaMessage} glodaMessage - The gloda message object
     * @return {ThreadVis.Message} - A new message
     */
    constructor(glodaMessage) {
        Object.seal(this);
        /**
         * Gloda message
         */
        this.#glodaMessage = glodaMessage;
    }

    /**
     * Get date of message
     * 
     * @return {Date} - The date of the message
     */
    get date() {
        return this.#glodaMessage.date;
    }

    /**
     * Get folder message is in
     * 
     * @return {String} - The folder of the message
     */
    get folder() {
        return this.#glodaMessage.folderURI;
    }

    /**
     * Get human-readable folder information for the folder the message is in.
     * Resolved lazily on first access and cached for the lifetime of this message object.
     *
     * @return {Object}
     *          .uri - The folder URI
     *          .name - The localised folder path below the account, e.g. "Inbox/Projects"
     *          .account - The display name of the account the folder belongs to (may be empty)
     */
    get folderInfo() {
        if (this.#folderInfo === undefined) {
            this.#folderInfo = resolveFolderInfo(this.#glodaMessage.folderURI);
        }
        return this.#folderInfo;
    }

    /**
     * Get human-readable folder name (path below the account) of the message
     *
     * @return {String} - The human-readable folder name, empty if unknown
     */
    get folderName() {
        return this.folderInfo.name;
    }

    /**
     * Get sender of message
     * 
     * @return {String} - The sender of the message
     */
    get from() {
        if (this.#glodaMessage.folderMessage) {
            return this.#glodaMessage.folderMessage.mime2DecodedAuthor;
        }
        return this.#glodaMessage.from;
    }

    /**
     * Parse email address from "From" header
     * 
     * @return {String} - The parsed email address
     */
    get fromEmail() {
        return this.#glodaMessage.from.value;
    }

    /**
     * Get message id
     * 
     * @return {String} - The message id
     */
    get id() {
        return this.#glodaMessage.headerMessageID;
    }

    /**
     * Get references
     * 
     * @return {Array<String>} - The parsed references header
     */
    get references() {
        if (this.#glodaMessage.folderMessage) {
            return References.get(this.#glodaMessage.folderMessage.getStringProperty("references"));
        }
        return [];
    }

    /**
     * Get original subject
     * 
     * @return {String} - The subject
     */
    get subject() {
        return this.#glodaMessage.subject;
    }

    /**
     * See if message is sent (i.e. in sent-mail folder)
     * 
     * @return {Boolean} - True if the message was sent by the user, false if not
     */
    get isSent() {
        let issent = false;
        // it is sent if it is stored in a folder that is marked as sent (if enabled)
        if (this.#glodaMessage.folderMessage) {
            issent ||= this.#glodaMessage.folderMessage.folder.isSpecialFolder(Components.interfaces.nsMsgFolderFlags.SentMail, true)
                    && Preferences.get(Preferences.SENTMAIL_FOLDERFLAG);
        }
        // or it is sent if the sender address is a local identity (if enabled)
        issent ||= SentMailIdentities[this.#glodaMessage.from.value]
                && Preferences.get(Preferences.SENTMAIL_IDENTITY);
        return issent;
    }

    /**
     * Get body of message
     * 
     * @return {String} - The body of the message
     */
    get body() {
        return this.#glodaMessage.indexedBodyText;
    }

    /**
     * Return message as string
     * 
     * @return {String} - The string representation of the message
     */
    toString() {
        return "Message: Subject: '" + this.subject + "'."
                + " From: '" + this.from + "'."
                + " MsgId: '" + this.id + "'."
                + " Date: '" + this.date + "'. "
                + " Folder: '" + this.folder + "'. "
                + " Refs: '" + this.references + "'. "
                + " Sent: '" + this.isSent + "'";
    }

    /**
     * Get the underlying nsIMsgDBHdr
     * 
     * @return {nsIMsgDBHdr} - The original nsIMsgDBHdr or null if not found
     */
    get msgDbHdr() {
        if (!this.#glodaMessage.folderMessage) {
            console.error(`ThreadVis: Unable to find nsIMsgDBHdr for message ${this.id}, probably in folder ${this.folder}. Either the message database (msf) for this folder is corrupt, or the global index is out-of-date.`);
        }
        return this.#glodaMessage.folderMessage;
    }

    get messageURI() {
        return this.#glodaMessage.folderMessageURI;
    }
}