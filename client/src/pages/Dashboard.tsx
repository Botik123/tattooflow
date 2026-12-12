import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/axios';

export const Dashboard = () => {
  const navigate = useNavigate();
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [formData, setFormData] = useState({
    clientName: '',
    clientPhone: '',
    serviceName: 'Тату-сеанс',
    date: '',
    time: '',
    price: 5000,
    depositAmount: 1000
  });

  const handleLogout = () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('userRole');
    navigate('/auth');
  };

  const fetchBookings = async () => {
    try {
      setLoading(true);
      const response = await api.get('/bookings', {
        headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` }
      });
      setBookings(response.data);
    } catch (error) {
      console.error('Ошибка при загрузке записей', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBookings();
  }, []);

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const startAt = new Date(`${formData.date}T${formData.time}:00`).toISOString();
      const endAt = new Date(new Date(startAt).getTime() + 2 * 60 * 60 * 1000).toISOString();

      await api.post('/bookings', {
        clientName: formData.clientName,
        clientPhone: formData.clientPhone,
        serviceName: formData.serviceName,
        startAt,
        endAt,
        price: Number(formData.price),
        depositAmount: Number(formData.depositAmount) 
      }, {
        headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` }
      });

      alert('Запись успешно создана!');
      setIsModalOpen(false);
      
      setFormData({ 
        clientName: '', 
        clientPhone: '', 
        serviceName: 'Тату-сеанс', 
        date: '', 
        time: '', 
        price: 5000,
        depositAmount: 1000
      });

      fetchBookings();
    } catch (error: any) {
      console.error(error);
      alert(error.response?.data?.error || 'Ошибка при создании записи');
    }
  };
    const handleMarkDepositPaid = async (bookingId: string) => {
    try {
      await api.patch(`/bookings/${bookingId}/deposit`, 
        { status: 'PAID' },
        { headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` } }
      );
      fetchBookings(); 
    } catch (error) {
      console.error(error);
      alert('Ошибка при обновлении депозита');
    }
  };

  return (
    <div className="min-h-screen bg-neutral-900 text-white flex">
      <aside className="w-64 bg-neutral-800 border-r border-neutral-700 p-4 flex flex-col">
        <h1 className="text-2xl font-bold text-blue-500 mb-8">TattooFlow</h1>
        <nav className="flex-1 space-y-2">
          <button className="w-full text-left px-4 py-2 bg-neutral-700 rounded-lg text-white font-medium">📅 Расписание</button>
          <button className="w-full text-left px-4 py-2 hover:bg-neutral-700/50 rounded-lg text-neutral-400 transition-colors">👥 Клиенты</button>
          <button className="w-full text-left px-4 py-2 hover:bg-neutral-700/50 rounded-lg text-neutral-400 transition-colors">💳 Депозиты</button>
        </nav>
        <button onClick={handleLogout} className="mt-auto w-full text-left px-4 py-2 text-red-400 hover:bg-red-500/10 rounded-lg transition-colors">🚪 Выйти</button>
      </aside>

      <main className="flex-1 p-8">
        <header className="flex justify-between items-center mb-8">
          <div>
            <h2 className="text-3xl font-bold">Дашборд</h2>
            <p className="text-neutral-400 mt-1">Добро пожаловать! Вот ваше расписание.</p>
          </div>
          <button onClick={() => setIsModalOpen(true)} className="bg-blue-600 hover:bg-blue-700 px-6 py-2.5 rounded-lg font-medium transition-colors">+ Создать запись</button>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-neutral-800 p-6 rounded-xl border border-neutral-700">
            <h3 className="text-neutral-400 text-sm font-medium mb-2">Всего записей</h3>
            <p className="text-3xl font-bold">{bookings.length}</p>
          </div>
          <div className="bg-neutral-800 p-6 rounded-xl border border-neutral-700">
            <h3 className="text-neutral-400 text-sm font-medium mb-2">Ожидают депозит</h3>
            <p className="text-3xl font-bold text-yellow-500">{bookings.filter(b => b.depositStatus === 'PENDING').length}</p>
          </div>
          <div className="bg-neutral-800 p-6 rounded-xl border border-neutral-700">
            <h3 className="text-neutral-400 text-sm font-medium mb-2">Свободные кресла</h3>
            <p className="text-3xl font-bold text-green-500">2</p>
          </div>
        </div>

        <div className="bg-neutral-800 rounded-xl border border-neutral-700 p-6">
          <h3 className="text-lg font-bold mb-4">Ближайшие записи</h3>
          
          {loading ? (
            <div className="text-neutral-500 text-center py-10">Загрузка...</div>
          ) : bookings.length === 0 ? (
            <div className="text-neutral-500 text-center py-10">Записей пока нет. Создайте первую!</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-neutral-700 text-neutral-400 text-sm">
                    <th className="pb-3 px-2">Клиент</th>
                    <th className="pb-3 px-2">Телефон</th>
                    <th className="pb-3 px-2">Дата и время</th>
                    <th className="pb-3 px-2">Услуга</th>
                    <th className="pb-3 px-2">Статус</th>
                    <th className="pb-3 px-2">Депозит</th> 
                    {/* <--- Новая колонка */}
                  </tr>
                </thead>
                <tbody>
                  {bookings.map((booking) => (
                    <tr key={booking.id} className="border-b border-neutral-700/50 hover:bg-neutral-700/20">
                      <td className="py-3 px-2 font-medium">{booking.clientName}</td>
                      <td className="py-3 px-2 text-neutral-400">{booking.clientPhone}</td>
                      <td className="py-3 px-2 text-neutral-400">
                        {new Date(booking.startAt).toLocaleDateString('ru-RU')} в {new Date(booking.startAt).toLocaleTimeString('ru-RU', {hour: '2-digit', minute:'2-digit'})}
                      </td>
                      <td className="py-3 px-2 text-neutral-400">{booking.serviceName}</td>
                      <td className="py-3 px-2">
                        <span className="px-2 py-1 bg-yellow-500/20 text-yellow-500 text-xs rounded-full">
                          {booking.status === 'PLANNED' ? 'Запланирована' : booking.status}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-neutral-400">
                        {booking.depositAmount > 0 ? (
                          <div className="flex items-center gap-2">
                            <span>{`${booking.depositAmount} ₽ (${booking.depositStatus === 'PENDING' ? 'Ожидает' : 'Оплачен'})`}</span>
                            {booking.depositStatus === 'PENDING' && (
                              <button
                                onClick={() => handleMarkDepositPaid(booking.id)}
                                className="text-xs px-2 py-1 bg-green-600 hover:bg-green-700 text-white rounded transition-colors"
                              >
                                Оплатить
                              </button>
                            )}
                          </div>
                        ) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <div className="bg-neutral-800 p-6 rounded-xl w-full max-w-md border border-neutral-700">
            <h3 className="text-xl font-bold mb-4">Новая запись</h3>
            <form onSubmit={handleCreateBooking} className="space-y-4">
              <div>
                <label className="block text-sm mb-1 text-neutral-400">Имя клиента</label>
                <input type="text" required value={formData.clientName} onChange={e => setFormData({...formData, clientName: e.target.value})} className="w-full p-2 bg-neutral-700 rounded border border-neutral-600 focus:border-blue-500 outline-none" />
              </div>
              <div>
                <label className="block text-sm mb-1 text-neutral-400">Телефон</label>
                <input type="tel" required value={formData.clientPhone} onChange={e => setFormData({...formData, clientPhone: e.target.value})} className="w-full p-2 bg-neutral-700 rounded border border-neutral-600 focus:border-blue-500 outline-none" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm mb-1 text-neutral-400">Дата</label>
                  <input type="date" required value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} className="w-full p-2 bg-neutral-700 rounded border border-neutral-600 focus:border-blue-500 outline-none" />
                </div>
                <div>
                  <label className="block text-sm mb-1 text-neutral-400">Время</label>
                  <input type="time" required value={formData.time} onChange={e => setFormData({...formData, time: e.target.value})} className="w-full p-2 bg-neutral-700 rounded border border-neutral-600 focus:border-blue-500 outline-none" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm mb-1 text-neutral-400">Стоимость (₽)</label>
                  <input type="number" required value={formData.price} onChange={e => setFormData({...formData, price: Number(e.target.value)})} className="w-full p-2 bg-neutral-700 rounded border border-neutral-600 focus:border-blue-500 outline-none" />
                </div>
                <div>
                  <label className="block text-sm mb-1 text-neutral-400">Депозит (₽)</label> {/* <--- Новое поле */}
                  <input type="number" required value={formData.depositAmount} onChange={e => setFormData({...formData, depositAmount: Number(e.target.value)})} className="w-full p-2 bg-neutral-700 rounded border border-neutral-600 focus:border-blue-500 outline-none" />
                </div>
              </div>
              
              <div className="flex space-x-4 pt-4">
                <button type="submit" className="flex-1 bg-blue-600 hover:bg-blue-700 py-2 rounded font-medium transition-colors">Создать</button>
                <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 bg-neutral-700 hover:bg-neutral-600 py-2 rounded font-medium transition-colors">Отмена</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};