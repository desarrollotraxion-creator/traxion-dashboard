/**
 * Directorio de Personal / Lista de Asistencia — Traxión Control Tower
 * Mapea IDs de WMS / Acreedor / Nómina (# Emp) a Nombre completo, Puesto y Tripulación.
 * Permite actualizar dinámicamente subiendo el CSV/Excel de Lista de Asistencia.
 */
window.TraxionDirectory = (function () {
  // Base precargada desde la Lista de Asistencia y catálogo de empleados
  // Formato compacto: [ttAcreedor, empId, nombre, puesto, tripulacion]
  const SEED_ROWS = [
    ['10013510', '90067', 'GARCIA MALDONADO JUAN DANIEL', 'Supervisor', 'A'],
    ['10122302', '', 'JESUS ALEXSANDER ZAVALA SAN JUAN', 'Verificador', 'A'],
    ['10077372', '91034', 'CONTRERAS GARCIA JOCSAN GABRIEL', 'Verificador embarque', 'A'],
    ['10122304', '', 'MARIANA LOPEZ HERNANDEZ', 'Verificador', 'A'],
    ['10104471', '91493', 'AVILES GARCES LEONEL', 'Verificador Naranja', 'A'],
    ['10121818', '', 'CRUZ PAULINO EPIFANIA', 'Verificador picking', 'A'],
    ['10013531', '90123', 'MORENO RESENDIZ CLAUDIO', 'Montacarguista Roja', 'A'],
    ['10013535', '90157', 'MARTINEZ ALMARAZ HUGO', 'Montacarguista Naranja', 'A'],
    ['10013636', '90441', 'MARTINEZ PEREZ JOSE MIGUEL', 'Montacarguista Roja', 'A'],
    ['10096067', '91330', 'CORNEJO SERRATO JOSE LUIS', 'Montacarguista Roja', 'A'],
    ['10115917', '', 'MIGUEL ZAMORANO ALVAREZ', 'Montacarguista', 'A'],
    ['10013558', '91112', 'ROJAS LIRA ADRIAN', 'Montacarguista Roja', 'A'],
    ['10122161', '', 'RAMIREZ ROBLES GIOVANNI', 'Montacarguista', 'A'],
    ['10120366', '', 'JESUS RUBIO CONRADO', 'Montacarguista', 'A'],
    ['10121487', '', 'FERNANDO JOSE GONZALEZ MENDEZ', 'Montacarguista', 'A'],
    ['10112334', '', 'JOSE AGUSTIN LIMA CIFUENTES', 'Montacarguista', 'A'],
    ['10044523', '91430', 'SOSA LEON JUAN ROBERTO', 'Ayudante General', 'A'],
    ['10114046', '', 'RICARDO JULIAN HERRERA', 'Ayudante General', 'A'],
    ['10115134', '', 'ALEJANDRA HERNANDEZ HERNANDEZ', 'Ayudante General', 'A'],
    ['10124019', '', 'PERLA MONSERRAT GONZALEZ ZUÑIGA', 'Ayudante General', 'A'],
    ['10105481', '91506', 'MARGARITO MARTINEZ CASTRO', 'Ayudante General', 'A'],
    ['10019739', '90480', 'SERRANO GOMEZ BENITO', 'Supervisor', 'B'],
    ['10013914', '90972', 'LAUREANO MARTINEZ JORGE ALAN', 'Verificador Recibo', 'B'],
    ['10111624', '91547', 'BRISEÑO AVILA MARINA GUADALUPE', 'Verificador Picking', 'B'],
    ['10114388', '', 'ALEJANDRO LOPEZ FIGUEROA', 'Verificador Embarque', 'B'],
    ['10122301', '', 'JAASIEL HERNANDEZ GABRIEL', 'Verificador', 'B'],
    ['10013494', '90027', 'FELIPE HERNANDEZ ALVAREZ', 'Montacarguista Roja', 'B'],
    ['10013499', '90036', 'LEAL GUEVARA GUSTAVO', 'Montacarguista Roja', 'B'],
    ['10088681', '', 'CRISTIAN DE JESUS HERNANDEZ ROMERO', 'Montacarguista Roja', 'B'],
    ['10120711', '', 'BENJAMIN CARLOS HERNANDEZ GUTIERREZ', 'Montacarguista Roja', 'B'],
    ['10049300', '91085', 'GOMEZ GARCIA JOSE GUADALUPE', 'Montacarguista Roja', 'B'],
    ['10109516', '91536', 'JESUS CEPEDA SOSA', 'Montacarguista Roja', 'B'],
    ['10013490', '90013', 'REYES PEÑA RAFAEL', 'Montacarguista Naranja', 'B'],
    ['10123827', '', 'ROMERO MARTINEZ JOSE DOLORES', 'Montacarguista Roja', 'B'],
    ['10043225', '', 'CARLOS OLIVARES ESTRADA', 'Montacarguista Roja', 'B'],
    ['10122575', '', 'JUAN CARLOS MENDOZA CHAVEZ', 'Montacarguista Roja', 'B'],
    ['10123041', '', 'MIGUEL ANGEL SANDOVAL JARQUIN', 'Ayudante General', 'B'],
    ['10013522', '90107', 'GONZALEZ OSORNIO JUAN MANUEL', 'Ayudante General', 'B'],
    ['10094975', '91309', 'GONZALEZ ALMARAZ LORENA', 'Ayudante General', 'B'],
    ['10013633', '90437', 'SILVA CARRANZA ENRIQUE', 'Ayudante General', 'B'],
    ['10115481', '', 'MARIA GUADALUPE IBARRA AVILA', 'Ayudante General', 'B'],
    ['10032430', '90570', 'LEON AGUILAR MARTIN DE JESUS', 'Supervisor', 'C'],
    ['10122299', '', 'DEVANNY PAOLA ENCARNACION GONZALEZ', 'Verificador', 'C'],
    ['10104479', '91494', 'MARTINEZ OLGUIN MARIA FERNANDA', 'Verificador Naranja', 'C'],
    ['10068131', '90901', 'ALVARADO SANCHEZ JOVANI SEBASTIAN', 'Verificador Recibo', 'C'],
    ['10116390', '', 'YOSELIN MONSERRAT GONZALEZ SANTIAGO', 'Verificador Picking', 'C'],
    ['10122297', '', 'BRISEYDA SOTO TRINIDAD', 'Verificador', 'C'],
    ['10013609', '90402', 'PIÑA OJEDA JOEL', 'Montacarguista Roja', 'C'],
    ['10029870', '90537', 'RAMIREZ MARTINEZ EDGAR ROGELIO', 'Montacarguista Roja', 'C'],
    ['10019733', '91484', 'PAULIN MELITON DANIEL', 'Montacarguista Roja', 'C'],
    ['10110243', '91538', 'FIGUEROA DIAZ RUBEN OMAR', 'Montacarguista Roja', 'C'],
    ['10104725', '91497', 'CESAR GUADALUPE ALCANTARA VAZQUEZ', 'Montacarguista Roja', 'C'],
    ['10104369', '91485', 'RANGEL DE MIGUEL JUAN', 'Montacarguista Roja', 'C'],
    ['10096728', '91350', 'SOSA RODRIGUEZ CARLOS GABRIEL', 'Montacarguista Roja', 'C'],
    ['10013487', '90009', 'ALVAREZ GOMEZ JOSE ANTONIO', 'Montacarguista Naranja', 'C'],
    ['10061418', '90814', 'FERNANDO RAMIREZ LUCAS', 'Montacarguista', 'C'],
    ['10102512', '91456', 'JIMENEZ MARTINEZ JUAN DIEGO', 'Montacarguista Roja', 'C'],
    ['10123963', '', 'GIOVANNI CALIXTO OLMOS LAGUNEZ', 'Montacarguista Roja', 'C'],
    ['10013625', '90429', 'HERNANDEZ CALLEJAS JOSE JUAN', 'Ayudante General', 'C'],
    ['10114670', '', 'RUIZ CORTES MARTHA ALICIA', 'Ayudante General', 'C'],
    ['10111463', '91545', 'LOPEZ RIVERA REINA MAGNOLIA', 'Ayudante General', 'C'],
    ['10114523', '', 'CAMACHO SALCEDO MARIA DEL ROSARIO', 'Ayudante General', 'C'],
    ['10123965', '', 'LUIS FERNANDO URIBE DEL REAL', 'Ayudante General', 'C'],
    ['10080062', '91082', 'FILOMENO ZAMUDIO VICTOR', 'Supervisor', 'D'],
    ['10013495', '90029', 'RAMOS OLIVARES ISMAEL', 'Verificador Embarque', 'D'],
    ['10084375', '91139', 'RUIZ SAAVEDRA OMAR SILVERIO', 'Verificador Recibo', 'D'],
    ['10121817', '', 'LORENZO GONZALEZ ANGEL SAUL', 'Verificador Picking', 'D'],
    ['10122303', '', 'JOSEDEK GUADALUPE GONZALEZ CHAVEZ', 'Verificador', 'D'],
    ['10100032', '91390', 'VALLEJO OROZCO BRENDA NIOBED', 'Verificador', 'D'],
    ['10108834', '91532', 'ORTIZ OTERO MIGUEL ANGEL', 'Montacarguista Roja', 'D'],
    ['10123699', '', 'JOSE ADRIAN ALCANTARA VAZQUEZ', 'Montacarguista Roja', 'D'],
    ['10085423', '91156', 'RAMIREZ PIÑA JOSE JUAN', 'Montacarguista Roja', 'D'],
    ['10095471', '91319', 'PACHECO CORCHADO LUIS JASIEL', 'Montacarguista Roja', 'D'],
    ['10087625', '91198', 'HERNANDEZ TULA SIMON RAFAEL', 'Montacarguista Roja', 'D'],
    ['10115135', '', 'LUIS FERNANDO PEREZ ORTIZ', 'Montacarguista Roja', 'D'],
    ['10085332', '91155', 'MECINAS RUIZ GERARDO', 'Montacarguista Roja', 'D'],
    ['10116154', '', 'JOSE ANTONIO COLIN PAZ', 'Montacarguista Roja', 'D'],
    ['10118966', '', 'ALEJANDRO GAYTAN MARTINEZ', 'Montacarguista Roja', 'D'],
    ['10124018', '', 'EDUARDO GUZMAN AGUILAR', 'Montacarguista Roja', 'D'],
    ['10122669', '', 'MARCO REYES FLORES', 'Montacarguista Naranja', 'D'],
    ['10108833', '91529', 'TIMOTEO GARCIA LIZBETH', 'Ayudante General', 'D'],
    ['10111273', '91544', 'ARTURO RESENDIZ MENDOZA', 'Ayudante General', 'D'],
    ['10103490', '91471', 'MORGAN MENDOZA MIRIAM', 'Ayudante General', 'D'],
    ['10105701', '91508', 'JAZMIN JAIMES NIEVES', 'Ayudante General', 'D'],
    ['10013493', '90019', 'ESQUIVEL MAGOS EVELINA', 'Ayudante General', 'MIXTO'],
    ['10013595', '90375', 'MIRANDA TORRES JESUS', 'Ayudante General', 'MIXTO'],
    ['10110236', '91539', 'LOPEZ CRUZ LAURA', 'Ayudante General', 'MIXTO'],
    ['10096792', '', 'MARTIN GUADALUPE NARVAEZ', 'SISTEMA', 'MIXTO'],
    ['10096192', '91337', 'NARVAEZ RAMIREZ MARTIN GUADALUPE', 'SISTEMA', 'MIXTO'],
    ['10100074', '91391', 'GOMEZ MARTINEZ DIEGO RAUL', 'Verificador Naranja', 'B'],
    ['10102369', '91452', 'TREJO MEJIA JUAN CARLOS', 'Montacarguista Naranja', 'D'],
    ['10106632', '91520', 'RAMIREZ GUTIERREZ LUIS ANGEL', 'Montacarguista Roja', 'D'],
    ['10100846', '91416', 'MENDOZA CRUZ GAEL', 'Montacarguista Roja', 'D'],
    ['', '91241', 'ALVAREZ LOPEZ ROGELIO', 'Montacarguista Roja', 'B'],
    ['', '91445', 'NUÑEZ DELGADO CARLOS ABEL', 'Montacarguista TAYCO', 'A'],
    ['', '91439', 'VEGA MENDOZA CARLOS ENRIQUE', 'Ayudante General', 'D'],
    ['', '91468', 'MEJIA CASTILLO GIOVANNI FERNANDO', 'Ayudante General', 'D'],
    ['', '91380', 'MARCELO ALEMAN ALONSO', 'Montacarguista Roja', 'A'],
    ['', '91358', 'GARCIA CRUZ ELEAZAR', 'Ayudante General', 'A'],
    ['', '91480', 'SANCHEZ BAUTISTA LUCIA DE JESUS', 'Ayudante General', 'D'],
    ['', '91495', 'HERNANDEZ VALDERAS JESUS', 'Montacarguista GAMA', ''],
    ['', '91496', 'JIMENEZ GUTIERREZ ROBERTO', 'Montacarguista GAMA', 'A'],
    ['', '91489', 'GOMEZ RAMIREZ DAVID', 'Ayudante General', 'D'],
    ['', '91377', 'BAUTISTA HERNANDEZ DAVID', 'Verificador Picking', 'D'],
    ['', '91483', 'GONZALEZ MAUPOME SINUE', 'Ayudante General', 'C'],
    ['', '91469', 'GONZALEZ MONDRAGON KEVIN ANTONIO', 'Montacarguista Roja', 'D'],
    ['10106206', '91515', 'GALEANA GOMEZ JOSE ANGEL', 'Ayudante General', 'D'],
    ['10105226', '91505', 'GUSTAVO CORONADO SAN JUAN', 'Ayudante General', 'A'],
    ['', '91523', 'ARCILA VILLAGRAN ELOINA', 'Ayudante General', 'B'],
    ['10095903', '91327', 'HERNANDEZ MATA JESSICA', 'Verificador Embarque', 'D'],
    ['10105009', '91502', 'CHAVEZ ORTIZ FRANCISCO JAVIER', 'Montacarguista Roja', 'A'],
    ['10056641', '91138', 'SENTECO CORTES ARTURO FRANCISCO', 'Verificador Picking', 'B'],
    ['10104458', '91491', 'CHAVEZ DEL ANGEL HECTOR SAMUEL', 'Verificador Embarque', 'D'],
    ['10100752', '91415', 'ASCAÑO CASTAÑEDA EDUARDO RAFAEL', 'Montacarguista Roja', 'D'],
    ['10116293', '', 'JESUS DANIEL DURAN CRUZ', 'Ayudante General', 'D'],
    ['10103728', '91476', 'REYNOSO OBREGON DANIEL', 'Verificador Embarque', 'C'],
    ['10116294', '', 'ERNESTO FERNANDO MIXTEGA CASTELLANOS', 'Ayudante General', 'A'],
    ['10101585', '', 'EFRAIN PERRUSQUIA RODRIGUEZ', 'Montacarguista', 'C'],
    ['10050295', '91543', 'MARTINEZ PEREZ ANAYELI LISET', 'Verificador', 'A'],
    ['10013458', '90499', 'ELIAS GARCIA MIRIAM JAZMIN', 'Verificador Recibo', 'D'],
    ['100117606', '', 'MORALES OSORNIO MANUEL', 'Ayudante General JR', 'D'],
    ['10116157', '', 'OMAR FERRUZA SANCHEZ', 'Montacarguista Roja', 'D'],
    ['10104455', '91488', 'PAULIN MARTINEZ CHRISTIAN', 'Montacarguista Roja', 'A'],
    ['10090649', '91250', 'QUINTANAR RESENDIZ GUADALUPE', 'Ayudante General', 'B'],
    ['10116291', '', 'JOSE OCTAVIO HERNANDEZ NIEVES', 'Ayudante General JR', 'B'],
    ['10110235', '91540', 'RAMIREZ PIÑA JUAN ISRAEL', 'Montacarguista Roja', 'C'],
    ['10013599', '90381', 'GARCIA NIEVES JUAN FRANCISCO', 'Montacarguista Roja', 'D'],
    ['10077771', '91043', 'CAMACHO RESENDIZ JOSE AGUSTIN', 'Montacarguista Roja', 'D'],
    ['10116712', '', 'AXEL ISMAEL RESENDIZ MARTINEZ', 'Ayudante General', 'D'],
    ['10091218', '91256', 'FLORES ARAUJO JOSE CARLOS', 'Verificador Naranja', 'B'],
    ['10109216', '91533', 'SIMON GARCIA IVAN', 'Montacarguista Roja', 'B'],
    ['10118580', '', 'ATANACIO HERRERA DIANA BEATRIZ', 'Ayudante General', 'B'],
    ['10039851', '', 'HECTOR HERNANDEZ SEBASTIANA', 'Montacarguista Roja', 'D'],
    ['10066113', '91141', 'PEREZ CASTILLO JOSE RAMIRO', 'Verificador Naranja', 'D'],
    ['10116867', '', 'LUIS ARMANDO MATEOS HERNANDEZ', 'Verificador Naranja', 'A'],
    ['10121485', '', 'EDUARDO RUIZ CAPISTRAN', 'Montacarguista', 'A'],
    ['10120365', '', 'ALEXIS HERNANDEZ FERRUZCA', 'Montacarguista', 'A'],
    ['10115495', '', 'JOSE GUADALUPE HERNANDEZ CARRANZA', 'Montacarguista Roja', 'B'],
    ['10121988', '', 'LOPEZ MORALES OSCAR AARON', 'Montacarguista', 'D'],
    ['10118113', '', 'SANDRA SILVA CHAVEZ', 'Ayudante General', 'D'],
    ['10116708', '', 'MARIA VALERIA VEGA MARTINEZ', 'Verificador Naranja', 'B'],
    ['10116709', '', 'ANA PAULINA BAUTISTA RAMIREZ', 'Verificador recibo', 'A'],
    ['10122165', '', 'OSVALDO PATIÑO MARTINEZ', 'Montacarguista Roja', 'D'],
    ['10118859', '', 'ROSALINO MOLINA RODRIGUEZ', 'Montacarguista Roja', 'D'],
    ['10123192', '', 'YAZMIN ALEJANDRA ALVAREZ VELAZQUEZ', 'Ayudante General', 'A'],
    ['10122670', '', 'NIGNAR DEVALIN MORALES CALDERON', 'Montacarguista Roja', 'D'],
    ['10100648', '91410', 'VELAZQUEZ CRUZ JOSE GUADALUPE', 'Montacarguista Roja', 'A'],
    ['10116392', '', 'RAMON LUNA CHAVEZ', 'Montacarguista Roja', 'A'],
    ['10119114', '', 'JUAN GABRIEL ALVAREZ GUILLEN', 'Ayudante General', 'D'],
    ['10115480', '', 'DIEGO EMANUEL VAZQUEZ RAUDA', 'Ayudante General', 'C'],
    ['10104457', '91490', 'BARBIS VARGAS EDUARDO', 'Verificador Recibo', 'D'],
    ['10117605', '', 'ORTIZ MORENO JORGE JESUS', 'Ayudante General', 'C'],
    ['10101526', '91433', 'JORGE JHONATAN HERNANDEZ BAUTISTA', 'Montacarguista Naranja', 'D'],
    ['10104906', '91501', 'HERNANDEZ ZEA HUGO ISMAEL', 'Montacarguista Roja', 'C'],
    ['10100747', '91413', 'RAMIREZ DELGADO JORGE', 'Montacarguista Roja', 'B'],
    ['10100855', '91417', 'PATIÑO', 'Montacarguista Naranja', 'A'],
    ['10100246', '91395', 'GARCIA LUNA MARICRUZ', 'Ayudante General', 'C'],
    ['10033679', '91360', 'ALVARADO SANTOYO ANA GABRIELA', 'Verificador Picking', 'C'],
    ['10074905', '90990', 'GOMEZ DE SANTIAGO CARLOS EDUARDO', 'Montacarguista Roja', 'C'],
    ['10109218', '91534', 'VEGA SALAZAR JUAN ANDRES', 'Montacarguista Roja', 'D'],
    ['10112099', '', 'ALAN EMMANUEL SALGADO', 'Ayudante General', 'C'],
    ['10109866', '91537', 'CALDERON ARAUJO DANIELA LIZETH', 'Ayudante General', 'A'],
    ['10099434', '91378', 'FLORES JIMENEZ CESAR AUGUSTO', 'Verificador Naranja', 'B'],
    ['10111462', '91546', 'YEPEZ CARMONA JOSE', 'Verificador Naranja', 'B'],
    ['10113816', '', 'ELIAS TRUJILLO CESAR', 'Verificador Picking', ''],
    ['10046265', '', 'DOMINGUEZ HERNANDEZ FRANCISCO JAVIER', 'Ayudante General', 'C'],
    ['10112968', '', 'JESUS JONATHAN GARCIA CLEMENTE', 'Montacarguista Roja', ''],
    ['10115271', '', 'JORGE LUIS CHIGO PAZ', 'Ayudante General', 'A'],
    ['10094895', '91304', 'ESPINOSA ELIZALDE ANDREA ABIGAIL', 'Ayudante General', 'D'],
    ['10013403', '', 'FELIPE MOSQUEDA GONZALEZ', 'Ayudante General', 'A'],
    ['10114045', '', 'RAMIREZ RESENDIZ MANUEL ALEJANDRO', 'Montacarguista Roja', 'D'],
    ['10013663', '91525', 'SINECIO PERALTA RIGOBERTO', 'COORDINADOR OVF', 'MIXTO'],
    ['10013485', '90006', 'CORDERO RESENDIZ GUILLERMO', '', ''],
    ['10013486', '90008', 'MEJIA RAMIREZ JOSE', '', ''],
    ['10013521', '90103', 'CRUZ HERNANDEZ LUIS ENRIQUE', '', ''],
    ['10035568', '90591', 'VILLAGRAN LOPEZ MARICELA', '', ''],
    ['10013524', '90113', 'BRAVO ALMARAZ ARELI JAQUELINE', '', ''],
    ['10013528', '90118', 'TREJO VILLAGRAN JOHVANI', '', ''],
    ['10058416', '90792', 'HERNANDEZ LOPEZ CHRISTIAN', '', ''],
    ['10037617', '90614', 'HERRERA MENDOZA JUAN ANTONIO', '', ''],
    ['10081684', '91105', 'CHAVEZ MARTINEZ ISABEL', '', ''],
    ['10087526', '91196', 'AVILA PALACIOS JUAN CARLOS', '', ''],
    ['10090631', '91248', 'MEDINA CALERO JOSE ALBERTO', '', ''],
    ['10013484', '90001', 'HIGAREDA CISNEROS ROLANDO ISRAEL', '', ''],
    ['10073332', '90970', 'ANAYA RAMIREZ GUADALUPE ERIZEMA', '', ''],
    ['10082240', '91195', 'PEREZ HERNANDEZ MARIA DE JESUS', '', ''],
    ['10013586', '90355', 'DIAZ MARTINEZ VALENTINA', '', ''],
    ['10013647', '90453', 'CHAVEZ GOMEZ MARIBEL', '', ''],
    ['10091143', '91255', 'ROSAS TOMAS ANAYELI', '', ''],
    ['10013537', '90160', 'RESENDIZ ORDAZ YOLANDA', '', ''],
    ['10063865', '91412', 'CORONA ALEGRIA OSCAR IVAN', '', ''],
    ['10013527', '90754', 'VAZQUEZ PAULINO JULIO CESAR', '', ''],
    ['10082446', '91111', 'GARCIA TREJO OSVALDO JESUS', '', ''],
    ['10107091', '91522', 'DORANTES VICTOR ALFREDO', '', ''],
    ['10098791', '91370', 'TRONCOSO MIRAMAR SERGIO ANTONIO', '', ''],
    ['10016841', '91482', 'LEON AGUILAR JUAN JOSE', '', ''],
    ['10013353', '91121', 'ARELLANO ORTEGA GARDENIA', '', ''],
    ['10098896', '91373', 'SANCHEZ VEGA MARIA ENEDINA', '', ''],
    ['10013598', '90378', 'CORDOVA ORTEGA CLAUDIA PATRICIA', '', ''],
    ['10061605', '90819', 'HERNANDEZ PEREZ MARIA JULIANA', '', ''],
    ['10096701', '91351', 'VAZQUEZ GARCIA DAVID', '', ''],
    ['10022092', '90491', 'VERDE LEON JOSE GUADALUPE', '', ''],
    ['10013491', '90016', 'PALOMINO LEDESMA JUAN CARLOS', '', ''],
    ['10013582', '90350', 'SANTIAGO MORALES GABRIEL', '', ''],
    ['10101008', '91421', 'AGUILAR SEGOVIA SUSANA JANET', '', ''],
    ['10095784', '91322', 'OLIVEROS DOMINGUEZ MARIA DEL ROSARIO', '', ''],
    ['10107493', '91526', 'NARANJO SORIA REYNEL', '', ''],
    ['10109514', '91535', 'PICHARDO PAZ AZUCENA', '', ''],
    ['10110864', '91542', 'ANAYA RAMIREZ SALMA', '', ''],
    ['10112789', '', 'PAEZ CAMACHO NORMA LAURA', '', ''],
    ['10121026', '', 'ARMENTA GRIJALVA SAMARA', '', ''],
    ['10121159', '', 'PINEDA PANTOJA DANIELA SARAHI', '', ''],
    ['10121160', '', 'CORCHADO TERRAZAS MARIA GUADALUPE', '', ''],
    ['10122300', '', 'LABRA HERNANDEZ FERNANDA JACQUELINE', '', ''],
    ['10122485', '', 'MENDOZA ARCILA EVELYN YURIDIA', '', '']
  ];

  let directoryMap = {};

  function cleanText(val) {
    return String(val ?? '').replace(/\s+/g, ' ').trim();
  }

  function cleanId(val) {
    const s = cleanText(val).replace(/\.0+$/, '');
    return /^\d{4,}$/.test(s) ? s : '';
  }

  function buildSeedMap() {
    const map = {};
    SEED_ROWS.forEach(([tt, empId, nombre, puesto, tripulacion]) => {
      const info = { tt, empId, nombre, puesto, tripulacion };
      if (tt) map[tt] = info;
      if (empId && !map[empId]) map[empId] = info;
    });
    return map;
  }

  directoryMap = buildSeedMap();

  function getMap() {
    return directoryMap;
  }

  function setMap(savedMap) {
    if (savedMap && typeof savedMap === 'object' && Object.keys(savedMap).length > 0) {
      directoryMap = savedMap;
    } else {
      directoryMap = buildSeedMap();
    }
  }

  function mergeEntries(entries) {
    let added = 0;
    let updated = 0;
    entries.forEach(entry => {
      const nombre = cleanText(entry.nombre);
      if (!nombre || /^VACANTE$/i.test(nombre)) return;
      const tt = cleanId(entry.tt);
      const empId = cleanId(entry.empId);
      if (!tt && !empId) return;

      const keys = [tt, empId].filter(Boolean);
      keys.forEach(k => {
        const prev = directoryMap[k];
        const next = {
          tt: tt || (prev ? prev.tt : ''),
          empId: empId || (prev ? prev.empId : ''),
          nombre: nombre || (prev ? prev.nombre : ''),
          puesto: cleanText(entry.puesto) || (prev ? prev.puesto : ''),
          tripulacion: cleanText(entry.tripulacion) || (prev ? prev.tripulacion : '')
        };
        if (!prev) added++;
        else if (prev.nombre !== next.nombre || prev.puesto !== next.puesto || prev.tripulacion !== next.tripulacion) updated++;
        directoryMap[k] = next;
      });
    });
    return {
      totalKeys: Object.keys(directoryMap).length,
      uniquePeople: getUniqueCount(),
      added,
      updated
    };
  }

  function getUniqueCount() {
    const names = new Set();
    Object.values(directoryMap).forEach(v => {
      if (v && v.nombre) names.add(v.nombre.toUpperCase());
    });
    return names.size;
  }

  const ALIASES = {
    'REYESRAF': '10013490'
  };

  function resolve(rawId) {
    const raw = cleanText(rawId).replace(/\.0+$/, '');
    const key = ALIASES[raw.toUpperCase()] || raw;
    const hit = directoryMap[key];
    if (hit && hit.nombre) {
      return {
        id: key,
        nombre: hit.nombre,
        puesto: hit.puesto || '',
        tripulacion: hit.tripulacion || '',
        found: true
      };
    }
    return {
      id: key || 'SIN USUARIO',
      nombre: key || 'SIN USUARIO',
      puesto: '',
      tripulacion: '',
      found: false
    };
  }

  function getName(rawId) {
    return resolve(rawId).nombre;
  }

  function parseAttendanceRows(rows) {
    const entries = [];
    let schema = null;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!row || !Array.isArray(row)) continue;

      const upper = row.map(c => cleanText(c).toUpperCase());
      const hasNombre = upper.includes('NOMBRE');

      // Detectar encabezados repetidos dentro de la misma hoja
      if (hasNombre && (upper.includes('TT') || upper.includes('NOMINA') || upper.includes('# ACREEDOR') || upper.includes('ID') || upper.includes('# EMP'))) {
        const idxNombre = upper.indexOf('NOMBRE');
        const idxPuesto = upper.indexOf('PUESTO');
        const idxTrip = upper.indexOf('TRIPULACION');
        const idxEmp = upper.indexOf('# EMP');
        const idxAcreedor = upper.indexOf('# ACREEDOR');
        const idxNomina = upper.indexOf('NOMINA');
        const idxId = upper.indexOf('ID');

        // Puede haber 2 columnas llamadas "TT" (una de turno/tripulacion y otra de # acreedor)
        const ttCols = [];
        upper.forEach((col, idx) => { if (col === 'TT') ttCols.push(idx); });
        const idxTT = idxAcreedor >= 0 ? idxAcreedor : (idxNomina >= 0 ? idxNomina : (ttCols.length ? ttCols[ttCols.length - 1] : -1));
        const idxEmpId = idxEmp >= 0 ? idxEmp : (idxId >= 0 ? idxId : -1);

        schema = { idxNombre, idxPuesto, idxTrip, idxTT, idxEmpId };
        continue;
      }

      if (!schema) continue;

      const nombre = schema.idxNombre >= 0 ? cleanText(row[schema.idxNombre]) : '';
      if (!nombre || /^NOMBRE$/i.test(nombre) || /^VACANTE$/i.test(nombre)) continue;

      const tt = schema.idxTT >= 0 ? cleanId(row[schema.idxTT]) : '';
      const empId = schema.idxEmpId >= 0 ? cleanId(row[schema.idxEmpId]) : '';
      if (!tt && !empId) continue;

      const puesto = schema.idxPuesto >= 0 ? cleanText(row[schema.idxPuesto]) : '';
      let tripulacion = schema.idxTrip >= 0 ? cleanText(row[schema.idxTrip]).toUpperCase() : '';
      if (!['A', 'B', 'C', 'D', 'MIXTO'].includes(tripulacion)) {
        // En algunas filas la tripulación está en la columna 1
        const c1 = cleanText(row[1]).toUpperCase();
        tripulacion = ['A', 'B', 'C', 'D', 'MIXTO'].includes(c1) ? c1 : '';
      }

      entries.push({ tt, empId, nombre, puesto, tripulacion });
    }

    return entries;
  }

  function parseAttendanceFile(file, callback) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (ext === 'xlsx' || ext === 'xls') {
      if (typeof XLSX === 'undefined') {
        callback({ ok: false, error: 'SheetJS no está disponible para leer archivos Excel.' });
        return;
      }
      const reader = new FileReader();
      reader.onload = function (e) {
        try {
          const wb = XLSX.read(e.target.result, { type: 'array' });
          let allEntries = [];
          wb.SheetNames.forEach(name => {
            const ws = wb.Sheets[name];
            const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
            allEntries = allEntries.concat(parseAttendanceRows(rows));
          });
          if (!allEntries.length) {
            callback({ ok: false, error: 'No se encontraron empleados con ID y Nombre en el Excel.' });
            return;
          }
          callback({ ok: true, entries: allEntries, fileName: file.name });
        } catch (err) {
          callback({ ok: false, error: err.message || 'Error al leer el archivo Excel.' });
        }
      };
      reader.onerror = function () {
        callback({ ok: false, error: 'No se pudo leer el archivo Excel del disco.' });
      };
      reader.readAsArrayBuffer(file);
      return;
    }

    // CSV / TXT
    const reader = new FileReader();
    reader.onload = function (e) {
      const parsed = Papa.parse(e.target.result || '', {
        header: false,
        skipEmptyLines: true
      });
      const entries = parseAttendanceRows(parsed.data || []);
      if (!entries.length) {
        callback({ ok: false, error: 'No se encontraron empleados con ID y Nombre en el CSV de asistencia.' });
        return;
      }
      callback({ ok: true, entries, fileName: file.name });
    };
    reader.onerror = function () {
      callback({ ok: false, error: 'No se pudo leer el archivo del disco.' });
    };
    reader.readAsText(file, 'UTF-8');
  }

  return {
    getMap,
    setMap,
    mergeEntries,
    getUniqueCount,
    resolve,
    getName,
    parseAttendanceRows,
    parseAttendanceFile
  };
})();
