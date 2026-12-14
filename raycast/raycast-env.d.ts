/// <reference types="@raycast/api">

/* 🚧 🚧 🚧
 * This file is auto-generated from the extension's manifest.
 * Do not modify manually. Instead, update the `package.json` file.
 * 🚧 🚧 🚧 */

/* eslint-disable @typescript-eslint/ban-types */

type ExtensionPreferences = {}

/** Preferences accessible in all the extension's commands */
declare type Preferences = ExtensionPreferences

declare namespace Preferences {
  /** Preferences accessible in the `search-calculators` command */
  export type SearchCalculators = ExtensionPreferences & {}
  /** Preferences accessible in the `lookup-drug` command */
  export type LookupDrug = ExtensionPreferences & {}
  /** Preferences accessible in the `search-files` command */
  export type SearchFiles = ExtensionPreferences & {}
  /** Preferences accessible in the `add-todo` command */
  export type AddTodo = ExtensionPreferences & {}
}

declare namespace Arguments {
  /** Arguments passed to the `search-calculators` command */
  export type SearchCalculators = {}
  /** Arguments passed to the `lookup-drug` command */
  export type LookupDrug = {
  /** Drug name */
  "drug": string
}
  /** Arguments passed to the `search-files` command */
  export type SearchFiles = {
  /** What's inside the file */
  "query": string
}
  /** Arguments passed to the `add-todo` command */
  export type AddTodo = {
  /** Call lab tomorrow 3pm #ward */
  "title": string
}
}

