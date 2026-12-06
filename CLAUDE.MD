# Perma — Permaculture Designer

## Project vision

Perma consists of two interconnected workstreams:

- Design a real permaculture habitat: a farm with vegetables, trees and chickens.
- Develop a reusable Angular application for designing permaculture habitats, using our own habitat as the first practical use case.

The habitat drives application requirements; the application supports measurements, mapping and design decisions. Prioritize practical field measurements and mapping before advanced design or planning features.

## First feature: forest inventory and measurement

The user has a small forest and needs to count, measure and map its trees.

### User requirements

- Start a project with an empty rectangular canvas of a specified length and width.
- Place trees on the canvas and assign a species/type (e.g. pine, oak).
- Record distances between any two trees.
- Support counting trees and mapping their locations.

Use meters for real-world dimensions, coordinates and distances. Keep rendering scale separate from physical coordinates.

### Important distinction

The current prototype calculates straight-line distances from manually placed coordinates. It does not yet support entering independently measured field distances or determining tree positions from those measurements. The original requirement to mark distances between trees may include this workflow; clarify it before choosing a measurement or trilateration implementation. Do not treat calculated distances as surveyed measurements.

## Technology and architecture

- Angular 21, TypeScript, standalone components.
- Initial implementation uses native HTML canvas (2D rendering context) and pointer events for mouse/touch/pen placement.
- Initial CLI setup proposed: SCSS, no routing.
- Angular FormsModule with ngModel for dimensions, scale and species selection.
- Simple in-memory state; no backend, persistence or services in the prototype.
- Keep the implementation simple and extensible. Separate domain data from rendering and interaction logic. Inspect the actual repository before changing architecture or assuming file names.

## Current prototype

The conversation produced a starter ZIP containing three source files, not a complete Angular CLI workspace:

```text
src/app/
  app.component.ts
  tree.model.ts
  tree-canvas/
    tree-canvas.component.ts
```

### Domain model

```ts
export type TreeType = 'pine' | 'oak' | 'birch' | 'spruce' | 'other';

export interface Tree {
  id: string;
  xM: number;
  yM: number;
  type: TreeType;
}
```

### App component

Owns map width, height, rendering scale, selected tree type and tree collection. Receives placement events, generates UUIDs with `crypto.randomUUID()`, updates the collection immutably, calculates pairwise distances and provides reset functionality.

Prototype defaults (not user-mandated): width 30 m, height 20 m, scale 20 px/m, selected type pine. Starts with no trees.

### Tree canvas component

Receives `widthM`, `heightM`, `scale`, `trees` and `nextTreeType` as inputs. Emits `addTree` with coordinates in meters and selected type. Uses `AfterViewInit` and `OnChanges` to initialize and redraw the canvas, and device pixel ratio for sharper rendering. The prototype uses an origin at the top-left, x increasing rightwards and y downwards.

### Distance calculation

For two trees A and B:

```ts
Math.hypot(a.xM - b.xM, a.yM - b.yM)
```

The existing implementation uses the equivalent square-root formula. Iterate over unique unordered pairs (i < j), giving n(n-1)/2 distances. Display in meters, rounded to two decimals for presentation only.

### Prototype status and limitations

- The ZIP is a source-only scaffold; it lacks package.json, angular.json, bootstrap files and other CLI workspace configuration.
- The ZIP version is simpler than the original code shown in chat: it omits the meter grid, explicit tree count, pair identifiers and richer layout. Restore these where appropriate.
- Distance lines on the canvas were discussed but are not implemented.
- No editing, deleting individual trees, saving/loading, import/export or field-measurement input yet.
- Validate positive finite dimensions and scale; handle canvas size limits and coordinate conversion accurately (including borders, resizing and device pixel ratio).
- Pairwise calculation and display are quadratic; consider scalability for large forest inventories.
- No successful build or runtime test has been established in this conversation.

## Local setup

If there is no existing Angular workspace, create one with Angular CLI 21:

```bash
npx @angular/cli@21 new permaculture-designer --standalone --style=scss --routing=false
cd permaculture-designer
```

Integrate the prototype source files and ensure the generated bootstrap imports the correct root component (`AppComponent` from `app.component.ts` if retaining the prototype naming). Install dependencies using the repository's chosen package manager and run the development server and build. If a workspace already exists, use its existing configuration rather than generating a replacement.

## Candidate next steps (proposed, not approved scope)

1. Select two trees and display a distance line with a label on the map.
2. Support manually recorded field distances separately from coordinate-derived distances; clarify the desired positioning workflow.
3. Edit, move and delete trees; show stable readable identifiers and counts by species.
4. Save/load projects and import/export JSON or CSV.
5. Calibrate scale using known reference points; support satellite, drone or other background imagery with alignment.
6. Add existing/planned/removed status and canopy/root-zone overlays.

## Longer-term direction

Potential future domain elements include vegetable beds, trees, chicken coops, zones, spatial layers, water and sunlight overlays, relationships between elements, and seasonal/succession views. These are exploratory ideas, not committed requirements. Avoid implementing them prematurely; let actual habitat-design needs drive development.

## Working guidance

- Keep the real habitat and reusable application conceptually distinct but connected.
- Prefer incremental, testable changes that satisfy the current measurement workflow.
- Preserve real-world units independently of zoom or display size.
- Distinguish user requirements, prototype defaults and proposed enhancements.
- Verify existing code and tooling before making changes; report assumptions, limitations and test results.
