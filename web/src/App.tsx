import './App.css';
import { Cube3D } from './components/Cube3D';
import { SidePanel } from './components/SidePanel';

function App() {
  return (
    <div className="app-layout">
      <main className="cube-stage">
        <Cube3D />
      </main>
      <SidePanel />
    </div>
  );
}

export default App;
