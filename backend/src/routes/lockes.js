const router = require('express').Router();
const { ownsLocke, ownsChampion } = require('../middleware/auth');
const c = require('../controllers/lockesController');

router.get('/', c.getLockes);
router.post('/', c.createLocke);
router.get('/full', c.getLockesFull);
router.get('/:id', c.getLockeById);
router.patch('/:id/status', ownsLocke, c.updateStatus);
router.delete('/:id', ownsLocke, c.deleteLocke);
router.put('/:id', ownsLocke, c.updateLocke);
router.put('/:id/champions/:championId', ownsChampion, c.updateChampion);
router.post('/:id/champions', ownsLocke, c.addChampion);
router.delete('/:id/champions/:championId', ownsChampion, c.deleteChampion);

module.exports = router;