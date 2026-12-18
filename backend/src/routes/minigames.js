const router = require('express').Router();
const c = require('../controllers/minigamesController');

router.get('/', c.getResults);
router.post('/', c.saveResult);

module.exports = router;
