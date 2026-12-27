// The first page starts with the work itself: two fields and the card
import { $, watchErrors } from './kit.js';
import { BASE } from './config.js';
import { maker } from './make.js';
watchErrors('intro');
export const box = maker(() => { location.href = BASE + '/app#ready'; });
$('#mk').replaceChildren(box);
