import styles from './legacy-style-data.json'

/** Legacy class names remain compatible, but CSS is owned by the rendered tree.
 * No factory-time DOM writes, sticky style ids, or detached unload resources.
 * The data file is regenerated from the active CSS modules by the build.
 */
export function LegacyStyles({ name }: { name: keyof typeof styles }) {
  return <style data-roy-relay-style={name}>{styles[name]}</style>
}
