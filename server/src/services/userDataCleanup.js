const defaults = {
  StressAssessment: require('../models/StressAssessment'),
  JournalEntry: require('../models/JournalEntry'),
  RelaxationActivity: require('../models/RelaxationActivity'),
  BehaviorEvent: require('../models/BehaviorEvent'),
  GamePlay: require('../models/GamePlay'),
  User: require('../models/User'),
  ProfileImage: require('../models/ProfileImage')
};

async function deleteUserData(userId, options = {}) {
  const models = options.models || defaults;
  const includeAccount = options.includeAccount === true;
  const operations = [
    models.StressAssessment.deleteMany({ user: userId }),
    models.JournalEntry.deleteMany({ user: userId }),
    models.BehaviorEvent.deleteMany({ user: userId }),
    models.GamePlay.deleteMany({ user: userId }),
    models.ProfileImage.deleteMany({ user: userId }),
    includeAccount
      ? models.RelaxationActivity.deleteMany({ user: userId })
      : models.RelaxationActivity.updateOne({ user: userId }, { $set: { sessions: [] } })
  ];
  if (includeAccount) operations.push(models.User.deleteOne({ _id: userId }));
  await Promise.all(operations);
}

module.exports = { deleteUserData };
