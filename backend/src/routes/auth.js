const router = require('express').Router();
const c = require('../controllers/authController');
const { requireUser } = require('../middleware/auth');

router.get('/trainers', c.listTrainers);
router.post('/login', c.login);
router.get('/me', requireUser, c.me);
router.put('/password', requireUser, c.changePassword);
router.put('/profile', requireUser, c.updateProfile);
router.put('/photo', requireUser, c.setPhoto);
router.put('/sprite', requireUser, c.setCustomSprite);

module.exports = router;
