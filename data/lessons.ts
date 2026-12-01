/** Each pair is English first, then natural conversational Spanish. */
export type Pair = readonly [string, string]
export type Pattern = { form:string; why:string; examples:Pair[]; alternatives?:string[][] }
export const patterns:Pattern[] = [
 { form:"¿Me puedes…?", why:"Follow puedes with an infinitive to ask one coworker for help. Use puede with someone you address as usted.", examples:[["Can you help me?","¿Me puedes ayudar?"],["Can you bring me water?","¿Me puedes traer agua?"],["Can you explain that to me?","¿Me puedes explicar eso?"]], alternatives:[["¿Puedes ayudarme?"],["¿Puedes traerme agua?"],["¿Puedes explicarme eso?"]]},
 { form:"Necesito…", why:"Add a noun for something you need or an infinitive for something you need to do.", examples:[["I need a break.","Necesito un descanso."],["I need to leave early.","Necesito salir temprano."],["I need another minute.","Necesito otro minuto."]]},
 { form:"Tengo que…", why:"Tengo que plus an infinitive describes an obligation. Change tengo to tenemos when the whole team needs to act.", examples:[["I have to clean the bar.","Tengo que limpiar la barra."],["We have to open soon.","Tenemos que abrir pronto."],["I have to call my sister.","Tengo que llamar a mi hermana."]]},
 { form:"¿Dónde está…?", why:"Use estar for the location of a specific thing. Use están to ask about several things.", examples:[["Where is the register?","¿Dónde está la caja?"],["Where are the glasses?","¿Dónde están los vasos?"],["Where is the exit?","¿Dónde está la salida?"]]},
 { form:"¿Cuánto falta…?", why:"Falta asks how much time or distance remains. Add para to name the event you are waiting for.", examples:[["How long until we close?","¿Cuánto falta para cerrar?"],["How much longer on the soup?","¿Cuánto falta para la sopa?"],["How far is it to the station?","¿Cuánto falta para llegar a la estación?"]]},
 { form:"Quiero… / Quisiera…", why:"Quiero expresses a wish directly. Quisiera softens a request when ordering or speaking with a guest.", examples:[["I want to learn more.","Quiero aprender más."],["I'd like a table for two.","Quisiera una mesa para dos."],["I'd like to pay.","Quisiera pagar."]]},
 { form:"Voy a…", why:"A form of ir plus a and an infinitive marks a future plan. Use vamos for we.", examples:[["I'm going to check.","Voy a revisar."],["We're going to eat together.","Vamos a comer juntos."],["I'm going to take the bus.","Voy a tomar el autobús."]],alternatives:[["Voy a checar."],[],["Voy a tomar el camión."]]},
 { form:"Acabo de…", why:"A form of acabar plus de and an infinitive says something happened just now.", examples:[["I just got here.","Acabo de llegar."],["We just finished.","Acabamos de terminar."],["I just took the order.","Acabo de tomar la orden."]]},
 { form:"¿Qué pasó…?", why:"Use the preterite for a completed event. Pasó means happened, while paso without an accent can mean I pass.", examples:[["What happened yesterday?","¿Qué pasó ayer?"],["Who called?","¿Quién llamó?"],["When did you arrive?","¿Cuándo llegaste?"]]},
 { form:"No entiendo…", why:"Put no before the conjugated verb to negate it. Todavía no says something has not happened yet.", examples:[["I don't understand the question.","No entiendo la pregunta."],["I don't know the answer.","No sé la respuesta."],["It's still not ready.","Todavía no está listo."]]},
 { form:"Hay… / Está…", why:"Hay introduces something that exists. Está locates an identified item. Hay stays the same with plural nouns.", examples:[["There's a clean table.","Hay una mesa limpia."],["The table is outside.","La mesa está afuera."],["There are two exits.","Hay dos salidas."]]},
 { form:"Soy… / Estoy…", why:"Use ser to identify a person or occupation and estar for a current state. Choose adjective endings to match the speaker.", examples:[["I'm a waiter.","Soy mesero."],["I'm on break.","Estoy en mi descanso."],["We're ready.","Estamos listos."]],alternatives:[["Soy camarero."],["Estoy de descanso."],["Estamos listas."]]},
 { form:"Te lo… / Se lo…", why:"Te says who receives the item. Lo replaces a masculine singular item. Before lo, le changes to se.", examples:[["I'll bring it to you. (a menu)","Te lo traigo."],["I'll give it to the guest. (a receipt, use pronouns)","Se lo doy."],["I'll bring them to you. (napkins)","Te las traigo."]]},
 { form:"Me levanto…", why:"A reflexive pronoun points the action back to the subject. Use me for I and nos for we.", examples:[["I get up early.","Me levanto temprano."],["We sit down here.","Nos sentamos aquí."],["I wash my hands.","Me lavo las manos."]]},
 { form:"Antes… / Ayer…", why:"The imperfect sets the scene or describes habits. Use the preterite for a completed event in that scene.", examples:[["I used to work here.","Antes trabajaba aquí."],["Yesterday I worked here.","Ayer trabajé aquí."],["It was raining when I arrived.","Llovía cuando llegué."]]},
 { form:"¿Podrías…?", why:"The conditional softens a request. Use podría when speaking to someone you address as usted.", examples:[["Could you repeat that?","¿Podrías repetir eso?"],["Could you speak more slowly?","¿Podrías hablar más despacio?"],["Could you cover my section?","¿Podrías cubrir mi sección?"]]},
 { form:"Espero que…", why:"Espero que introduces a wish about another subject. Follow it with the present subjunctive, such as puedas, salga or tengan.", examples:[["I hope you can come.","Espero que puedas venir."],["I hope everything goes well.","Espero que todo salga bien."],["I hope you all have time.","Espero que tengan tiempo."]]}
]
export const levels = [
 {name:"Survival Spanish",goal:"Find your way, ask for help, and check what you heard.",patterns:[0,3,9],category:"Greetings"},
 {name:"Restaurant Ready",goal:"Coordinate tickets, tables, timing, and breaks.",patterns:[1,2,4],category:"Kitchen communication"},
 {name:"Everyday Conversations",goal:"Describe routines, needs, and plans outside work.",patterns:[5,6,13],category:"Practical requests"},
 {name:"Sentence Independence",goal:"Give fuller answers using location, past actions, and pronouns.",patterns:[7,10,12],category:"Questions"},
 {name:"Social Spanish",goal:"Tell a story and make a polite request.",patterns:[8,14,15],category:"Opinions"},
 {name:"Conversational Independence",goal:"Discuss your role, recent events, and hopes in connected sentences.",patterns:[11,14,16],category:"Social plans"}
]
type Response = {es:string; en:string; accepts:string[]}
type Route = {line:Response; reply:string; next:Response; outcome:string}
export type Scenario = {title:string;role:string;setting:string;line:string;routes:[Route,Route];distractor:Response;feedback:string}
const r=(es:string,en:string,...accepts:string[]):Response=>({es,en,accepts})
const route=(line:Response,reply:string,next:Response,outcome:string):Route=>({line,reply,next,outcome})
export const scenarios:Scenario[]=[
 {title:"Friday dinner rush",role:"Food runner",setting:"Two plates are at the pass. You can confirm the table or clear a path.",line:"¡Salen dos platos! ¿Me echas la mano?",routes:[
 route(r("¿A qué mesa van?","Which table are they for?","¿Para qué mesa son?"),"Van a la doce. La gente ya está esperando.",r("Voy para la doce.","I'm heading to twelve.","Voy a la mesa doce."),"The runner knows who is taking the plates."),
 route(r("Te abro paso.","I'll clear a path for you.","Te hago espacio."),"Gracias. Hay una charola detrás de ti.",r("Ya la vi, gracias.","I see it, thanks.","Ya la vi."),"You make room for the runner and confirm the warning.")],distractor:r("¿Nos trae la cuenta?","Could you bring us the check?"),feedback:"The runner needs help moving plates. Ask where they go or offer to clear the way."},
 {title:"Before the doors open",role:"Manager",setting:"The patio opens in ten minutes. Volunteer for one opening task.",line:"Faltan los cubiertos y todavía no hay agua en las mesas.",routes:[
 route(r("Yo pongo los cubiertos.","I'll set out the silverware."),"Están en el cajón de abajo.",r("¿Cuántos pongo por mesa?","How many should I put at each table?"),"You confirm the place settings before guests arrive."),
 route(r("Yo lleno las jarras.","I'll fill the pitchers."),"Llénalas con agua fría, por favor.",r("¿También les pongo hielo?","Should I put ice in them too?"),"You check how the manager wants the water served.")],distractor:r("Ya cerramos.","We've already closed."),feedback:"Faltan means items are still missing. Offer to handle either task."},
 {title:"At the kitchen pass",role:"Cook",setting:"A ticket is waiting on one side dish. Coordinate its timing.",line:"El pescado ya está, pero falta el arroz.",routes:[
 route(r("¿Cuánto falta para el arroz?","How much longer on the rice?"),"Unos dos minutos.",r("Le aviso al mesero.","I'll tell the server.","Voy a avisarle al mesero."),"The server can give the guests a realistic update."),
 route(r("¿Espero aquí?","Should I wait here?"),"Sí, te aviso cuando salga.",r("Perfecto, aquí me quedo.","Perfect, I'll stay here.","Aquí me quedo."),"You stay at the pass until the order is complete.")],distractor:r("Ya cobré el arroz.","I already charged for the rice."),feedback:"Falta el arroz means the rice has yet to come out. Address timing."},
 {title:"The wrong side dish",role:"Guest",setting:"The guest received fries after ordering a salad.",line:"Disculpe, pedí ensalada y me trajeron papas.",routes:[
 route(r("Le traigo la ensalada.","I'll bring you the salad."),"Gracias. Sin aderezo, por favor.",r("Claro, sin aderezo.","Of course, no dressing."),"The guest confirms the corrected side."),
 route(r("Déjeme revisar su orden.","Let me check your order."),"Sí, era la ensalada de la casa.",r("Voy a avisarle a la cocina.","I'll let the kitchen know.","Le aviso a la cocina."),"The kitchen receives the corrected request.")],distractor:r("¿Le traigo más papas?","Shall I bring you more fries?"),feedback:"The guest wants the side they ordered. Offer the salad or check the ticket."},
 {title:"A guest is still waiting",role:"Guest",setting:"A guest asks about a delayed entrée. Find out what happened.",line:"Todos ya están comiendo. ¿Qué pasó con mi plato?",routes:[
 route(r("Voy a preguntar en la cocina.","I'll ask in the kitchen."),"Se lo agradezco. Pedí los tacos.",r("Regreso en un momento.","I'll be right back.","Ahorita regreso."),"The guest knows who will follow up."),
 route(r("¿Me recuerda qué pidió?","Could you remind me what you ordered?"),"Los tacos de pescado.",r("Gracias, voy a revisar la comanda.","Thanks, I'll check the ticket."),"You identify the exact order before following up.")],distractor:r("¿Le retiro el plato?","May I take your plate?"),feedback:"The diner hasn't received a plate yet. Ask what they ordered or offer to check."},
 {title:"Two hands at the bar",role:"Bartender",setting:"The bar is busy and needs a restock.",line:"Se nos acabó el hielo y quedan pocos vasos.",routes:[
 route(r("Voy por hielo.","I'll go get ice.","Traigo hielo."),"La cubeta está debajo de la barra.",r("¿La lleno toda?","Should I fill it all the way?"),"You confirm how much ice to bring."),
 route(r("Yo traigo los vasos.","I'll bring the glasses."),"Necesito de los altos.",r("¿Con una charola basta?","Is one tray enough?"),"You check the quantity and the glass size.")],distractor:r("Se acabó mi turno.","My shift ended."),feedback:"The bartender names two shortages. Pick one to address."},
 {title:"Running food to the patio",role:"Server",setting:"A plate needs to reach the correct guest outside.",line:"¿Puedes llevar este plato al patio?",routes:[
 route(r("¿A qué mesa lo llevo?","Which table should I take it to?"),"A la dieciocho, junto a la puerta.",r("La dieciocho, entendido.","Eighteen, got it."),"You repeat the table number before leaving."),
 route(r("¿Qué plato es?","Which dish is it?"),"Es el salmón de la mesa dieciocho.",r("Llevo el salmón.","I'm taking the salmon."),"You confirm the dish and its destination.")],distractor:r("¿Puedo cerrar el patio?","Can I close the patio?"),feedback:"The server needs a plate delivered. Confirm either its destination or the dish."},
 {title:"Reset a four-top",role:"Busser",setting:"A party is about to be seated at a freshly cleared table.",line:"Ya levanté los platos de la quince. ¿Me ayudas a montarla?",routes:[
 route(r("Yo limpio la mesa.","I'll wipe the table."),"Usa el trapo limpio, por favor.",r("¿Dónde está el trapo limpio?","Where's the clean cloth?"),"You locate the right supplies for the reset."),
 route(r("Yo pongo las servilletas.","I'll set out the napkins."),"Van a ser cuatro personas.",r("Pongo cuatro, entonces.","I'll put out four, then."),"The table is set for the incoming party.")],distractor:r("Ya tomé su orden.","I already took their order."),feedback:"Montar una mesa means to set it for the next guests."},
 {title:"Last call and closing",role:"Manager",setting:"The last diners have left and the team is dividing closing tasks.",line:"Hay que barrer el comedor y sacar la basura.",routes:[
 route(r("Yo barro el comedor.","I'll sweep the dining room."),"Empieza por el fondo.",r("¿También barro la entrada?","Should I sweep the entrance too?"),"The manager can assign the remaining area."),
 route(r("Yo saco la basura.","I'll take out the trash."),"Hay otra bolsa en la barra.",r("Me llevo las dos.","I'll take both."),"You confirm that both bags are covered.")],distractor:r("¿Cuántos van a comer?","How many people will be dining?"),feedback:"Hay que describes tasks that need doing. Volunteer for one."},
 {title:"Cover a coworker’s section",role:"Server",setting:"A coworker is taking a break. Confirm the handoff.",line:"Voy a mi descanso. ¿Me cubres la sección?",routes:[
 route(r("Sí, ¿qué mesas tienes?","Yes, which tables do you have?"),"De la veinte a la veinticuatro.",r("Yo me encargo de esas mesas.","I'll take care of those tables."),"You confirm your temporary section."),
 route(r("Claro, ¿hay algo pendiente?","Sure, is anything pending?"),"La veintidós está esperando la cuenta.",r("Le llevo la cuenta.","I'll take them the check."),"You pick up the outstanding request.")],distractor:r("Quisiera reservar una mesa.","I'd like to reserve a table."),feedback:"Cubrir una sección means to cover someone's tables. Clarify the tables or pending requests."},
 {title:"A special request",role:"Guest",setting:"The guest wants to check whether an ingredient is in a dish.",line:"¿Sabe si la salsa lleva cacahuate?",routes:[
 route(r("Lo confirmo con la cocina.","I'll confirm that with the kitchen."),"Gracias por preguntar.",r("Regreso cuando me confirmen.","I'll come back when they confirm."),"You leave the ingredient question with the kitchen and promise an update."),
 route(r("¿Quiere que llame al gerente?","Would you like me to get the manager?"),"Sí, por favor.",r("Enseguida le aviso.","I'll let them know right away."),"The manager is brought into the conversation.")],distractor:r("No creo que lleve.","I don't think it contains any."),feedback:"The guest needs confirmed ingredient information. Offer to check with staff who can verify it."}
]
export const programTasks = [
 ["Hear the phrase","Listen to the model, look away, and say it from memory."],
 ["Change one detail","Swap a person, place, or item and say your own version."],
 ["Recall without a cue","Translate the English prompt aloud before checking the model."],
 ["Listen and respond","Listen twice and give a related answer in Spanish."],
 ["Use it in context","Imagine a coworker asking this question and give a complete reply."],
 ["Retrieve and connect","Link today's expression to a phrase from an earlier lesson."],
 ["Weekly checkpoint","Recall three examples independently. Missed examples return for review."]
] as const
