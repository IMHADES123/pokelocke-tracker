const router = require('express').Router();
const { ownsLegend } = require('../middleware/auth');
const c = require('../controllers/legendsController');

router.get('/', c.getLegends);
router.get('/sources', c.getSources);
router.post('/', c.createLegend);
router.put('/image', c.setCustomImage); // antes de /:id
router.put('/:id', ownsLegend, c.updateLegend);
router.delete('/:id', ownsLegend, c.deleteLegend);

module.exports = router;