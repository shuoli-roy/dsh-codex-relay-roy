// Types for the copied, self-contained github-updater.js helper. The helper
// itself is shared with the other shuoli-roy plugins and must not be edited
// here; see the header of github-updater.js for its behavior and provenance.
import type * as React from 'react'

/** Package/repository selection passed to installGithubUpdater(). */
export interface GithubUpdaterOptions {
  /** npm package name of the bundle this updater is allowed to act on. */
  packageName: string
  /** Canonical GitHub repository name used for tag checks and update specs. */
  repo: string
  /** GitHub owner; the helper defaults to "shuoli-roy". */
  owner?: string
  /** Legacy repository names accepted in an installed Git source. */
  repos?: readonly string[]
}

export interface GithubUpdaterToolkit {
  installGithubUpdater(
    ctx: unknown,
    react: typeof React,
    options: GithubUpdaterOptions,
  ): unknown
  createUi(): {
    GithubUpdatePanel: React.ComponentType<Record<string, unknown>>
    GithubUpdateAction: React.ComponentType<Record<string, unknown>>
    useLocale: (scope: unknown) => string
  }
}

/** Build the updater toolkit bound to the React instance used by the client. */
export function createGithubUpdaterToolkit(react: typeof React): GithubUpdaterToolkit
