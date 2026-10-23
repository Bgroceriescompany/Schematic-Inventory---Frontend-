// Initial Fallback Sync Notification settings and subscribed users

export const INITIAL_SYNC_NOTIFICATION_CONFIG = {
  useIntegrate: true,
  useInterval: true,
  intervalValue: '1-min',

  productUsers: [
    {
      id: 1,
      userId: 1,
      username: 'Badmin',
      fullName: 'Badmin Administrator',
      role: 'ADMIN',
    },
  ],

  priceUsers: [
    {
      id: 2,
      userId: 2,
      username: 'piseth.c',
      fullName: 'Piseth Chan',
      role: 'MANAGER',
    },
  ],

  taxUsers: [
    {
      id: 3,
      userId: 1,
      username: 'Badmin',
      fullName: 'Badmin Administrator',
      role: 'ADMIN',
    },
  ],

  customerUsers: [
    {
      id: 4,
      userId: 2,
      username: 'piseth.c',
      fullName: 'Piseth Chan',
      role: 'MANAGER',
    },
    {
      id: 5,
      userId: 3,
      username: 'sreynoch.h',
      fullName: 'Sreynoch Heng',
      role: 'CASHIER',
    },
  ],
}
