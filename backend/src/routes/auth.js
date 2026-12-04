const router = require('express').Router();
const c = require('../controllers/authController');
const { requireUser } = require('../middleware/auth');

router.get('/trainers', c.listTrainers);
router.post('/login', c.login);
router.get('/me', requireUser, c.me);
router.put('/password', requireUser, c.changePassword);

module.exports = router;
