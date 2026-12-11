import { useNavigate } from 'react-router-dom';

export const Dashboard = () => {
  const navigate = useNavigate();

  const handleLogout = () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('userRole');
    navigate('/auth');
  };

  return (
    <div className="min-h-screen bg-neutral-900 text-white flex">
      {/* Sidebar (Боковое меню) */}
      <aside className="w-64 bg-neutral-800 border-r border-neutral-700 p-4 flex flex-col">
        <h1 className="text-2xl font-bold text-blue-500 mb-8">TattooFlow</h1>
        
        <nav className="flex-1 space-y-2">
          <button className="w-full text-left px-4 py-2 bg-neutral-700 rounded-lg text-white font-medium">
            📅 Расписание
          </button>
          <button className="w-full text-left px-4 py-2 hover:bg-neutral-700/50 rounded-lg text-neutral-400 transition-colors">
            👥 Клиенты
          </button>
          <button className="w-full text-left px-4 py-2 hover:bg-neutral-700/50 rounded-lg text-neutral-400 transition-colors">
            💳 Депозиты
          </button>
          <button className="w-full text-left px-4 py-2 hover:bg-neutral-700/50 rounded-lg text-neutral-400 transition-colors">
            ⚙️ Профиль
          </button>
        </nav>

        <button 
          onClick={handleLogout}
          className="mt-auto w-full text-left px-4 py-2 text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
        >
          🚪 Выйти
        </button>
      </aside>

      {/* Main Content (Основной контент) */}
      <main className="flex-1 p-8">
        <header className="mb-8">
          <h2 className="text-3xl font-bold">Дашборд</h2>
          <p className="text-neutral-400 mt-1">Добро пожаловать! Вот ваше расписание на сегодня.</p>
        </header>

        {/* Карточки со статистикой */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-neutral-800 p-6 rounded-xl border border-neutral-700">
            <h3 className="text-neutral-400 text-sm font-medium mb-2">Записей сегодня</h3>
            <p className="text-3xl font-bold">3</p>
          </div>
          <div className="bg-neutral-800 p-6 rounded-xl border border-neutral-700">
            <h3 className="text-neutral-400 text-sm font-medium mb-2">Ожидают депозит</h3>
            <p className="text-3xl font-bold text-yellow-500">1</p>
          </div>
          <div className="bg-neutral-800 p-6 rounded-xl border border-neutral-700">
            <h3 className="text-neutral-400 text-sm font-medium mb-2">Свободные кресла</h3>
            <p className="text-3xl font-bold text-green-500">2</p>
          </div>
        </div>

        {/* Ближайшие записи (заглушка) */}
        <div className="bg-neutral-800 rounded-xl border border-neutral-700 p-6">
          <h3 className="text-lg font-bold mb-4">Ближайшие записи</h3>
          <div className="text-neutral-500 text-center py-10">
            Здесь будет список записей (F-01)
          </div>
        </div>
      </main>
    </div>
  );
};