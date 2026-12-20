import { Sidebar } from './components/Sidebar.tsx';
import { MediaLibrary } from './features/media/MediaLibrary.tsx';

export default function App() {
  return (
    <div className="flex h-full">
      <Sidebar />
      <main className="min-w-0 flex-1">
        <MediaLibrary />
      </main>
    </div>
  );
}
