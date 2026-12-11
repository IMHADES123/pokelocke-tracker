const router = require('express').Router();
const { ownsLocke, ownsChampion } = require('../middleware/auth');
const c = require('../controllers/lockesController');
const b = require('../controllers/battlesController');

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

// Combates al mejor de 3 (solo Duallocke; cualquiera de los dos entrenadores)
router.get('/:id/battles', b.getBattles);
router.post('/:id/battles', ownsLocke, b.addBattle);
router.put('/:id/battles/:battleId', ownsLocke, b.updateBattle);
router.delete('/:id/battles/:battleId', ownsLocke, b.deleteBattle);

module.exports = router;