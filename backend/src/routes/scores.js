const router = require('express').Router();
const { ownsLog, ownsLogPokemon } = require('../middleware/auth');
const c = require('../controllers/scoresController');

router.get('/logs', c.getLogs);
router.post('/logs', c.createLog);
router.get('/logs/:id', c.getLog);
router.delete('/logs/:id', ownsLog, c.deleteLog);
router.post('/logs/:id/pokemon', ownsLog, c.addPokemon);

router.put('/pokemon/:pid', ownsLogPokemon, c.updatePokemon);
router.patch('/pokemon/:pid/stat', ownsLogPokemon, c.changeStat);
router.patch('/pokemon/:pid/dead', ownsLogPokemon, c.setDead);
router.delete('/pokemon/:pid', ownsLogPokemon, c.deletePokemon);
router.patch('/pokemon/:pid/evolve', ownsLogPokemon, c.evolvePokemon);

module.exports = router;