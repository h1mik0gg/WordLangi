import { get, run, scalar } from './server/db.js';

const email = 'svivs_dzn@mail.ru';

// Проверяем, что аккаунт существует
const user = get(
  'SELECT id, name, email, role_id FROM users WHERE email = ?',
  [email]
);

if (!user) {
  console.log('Пользователь не найден:', email);
  process.exit(1);
}

// Находим роль администратора
const adminRoleId = scalar(
  'SELECT id FROM roles WHERE name = ?',
  ['admin']
);

if (!adminRoleId) {
  console.log('Роль admin не найдена в таблице roles.');
  process.exit(1);
}

// Назначаем роль
run(
  'UPDATE users SET role_id = ? WHERE id = ?',
  [adminRoleId, user.id]
);

console.log('Роль успешно изменена!');
console.log('Пользователь:', user.email);
console.log('Новая роль: admin');