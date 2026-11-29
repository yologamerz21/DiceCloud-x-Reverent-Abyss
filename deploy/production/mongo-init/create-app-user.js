// Runs once, when the database volume is first created. Gives the app its own
// login so it never uses the root account: read and write on its database, and
// read on `local` for oplog tailing.
db.getSiblingDB('admin').createUser({
  user: 'dicecloud',
  pwd: process.env.MONGO_APP_PASSWORD,
  roles: [
    { role: 'readWrite', db: 'dicecloud' },
    { role: 'read', db: 'local' },
  ],
});
