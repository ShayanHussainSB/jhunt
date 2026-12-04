// The storage layer. The server, the scripts in tools/ and the agent tool all read and write through this and nothing else.
module.exports = {
  ...require('./db.js'),      // open, tx, close, dataDir, snapshot
  ...require('./kv.js'),      // settings, docs, snapshots
  ...require('./log.js'),     // history, usage, queue
  ...require('./files.js'),   // appDir, masterDir, linkedinDir, uploadsDir, trashDir, inside
  ...require('./keys.js'),    // keysOf, slug
  jobs: require('./jobs.js'),
  profile: require('./profile.js'),
  SECTIONS: require('./profile.js').SECTIONS,
  StoreError: require('./jobs.js').StoreError,
}
