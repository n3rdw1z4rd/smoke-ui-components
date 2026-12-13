# @n3rdw1z4rd/smoke-ui-components (moved)

The components are now part of [`@n3rdw1z4rd/core`](https://github.com/n3rdw1z4rd/core), at
`@n3rdw1z4rd/core/smoke-ui/components`: see `src/smoke-ui/components/README.md` there. This
package's last version only re-exports them, so code that still imports
`@n3rdw1z4rd/smoke-ui-components` keeps working while you switch:

```ts
// was
import { Panel, Slider, setTheme } from "@n3rdw1z4rd/smoke-ui-components";
// now
import { Panel, Slider, setTheme } from "@n3rdw1z4rd/core/smoke-ui/components";
```

Everything this package had is there under the same names, along with many more components.
`docs/CONSOLIDATION.md` moved to core too (`src/smoke-ui/components/CONSOLIDATION.md`).
