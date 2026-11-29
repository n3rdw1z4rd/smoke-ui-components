import { Dock, DockHost, DockLayout } from '../src';

// laid out as the voxel editor is: Palette on the left; Scene on the right, Model under it, View under that
const layout = new DockLayout('smoke-ui-components.demo.docks', [
    { id: 'palette', edge: 'left', size: 220 },
    { id: 'scene', edge: 'right', size: 260 },
    { id: 'model', anchor: 'scene', edge: 'bottom', size: 220 },
    { id: 'view', anchor: 'model', edge: 'bottom', size: 150 },
]);

const filler = (n: number) => <div className="filler">{Array.from({ length: n }, (_, i) => <div>line {i + 1}</div>)}</div>;
const view = <div className="view">center</div> as HTMLElement;

document.getElementById('app')!.append(
    <div className="bar">
        smoke-ui-components · docks: drag a title to move, a border to resize (past its smallest folds it)
        <button onClick={() => layout.reset()}>Reset layout</button>
    </div>,
    <DockHost layout={layout} center={view}>
        <Dock id="palette" title="Palette">{filler(40)}</Dock>
        <Dock id="scene" title="Scene">{filler(6)}</Dock>
        <Dock id="model" title="Model">{filler(8)}</Dock>
        <Dock id="view" title="View">{filler(5)}</Dock>
    </DockHost>,
);
