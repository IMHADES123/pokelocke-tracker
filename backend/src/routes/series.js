const router = require('express').Router();
const { ownsSeries } = require('../middleware/auth');
const c = require('../controllers/seriesController');

router.get('/', c.getSeries);
router.post('/', c.createSeries);
router.put('/:id', ownsSeries, c.updateSeries);
router.delete('/:id', ownsSeries, c.deleteSeries);

module.exports = router;