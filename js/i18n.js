// Interface translations. The views are written in English; this layer watches
// the page and swaps interface text (labels, buttons, headings, placeholders)
// for the chosen language as it appears. Your own data — subscription names,
// notes, amounts — is never changed. Longer explanatory sentences stay in
// English. The choice is per device (it also applies to the sign-in screen).

export const LANGUAGES = [
  ['en', 'English'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch'], ['pt', 'Português'], ['hi', 'हिन्दी'],
];
const COLS = ['es', 'fr', 'de', 'pt', 'hi'];
const KEY = 'subscope.lang';

// English | Spanish | French | German | Portuguese | Hindi
const TABLE = `
Overview|Resumen|Vue d’ensemble|Übersicht|Visão geral|अवलोकन
Subscriptions|Suscripciones|Abonnements|Abonnements|Assinaturas|सदस्यताएँ
My Subscriptions|Mis suscripciones|Mes abonnements|Meine Abonnements|Minhas assinaturas|मेरी सदस्यताएँ
Calendar|Calendario|Calendrier|Kalender|Calendário|कैलेंडर
Payments Calendar|Calendario de pagos|Calendrier des paiements|Zahlungskalender|Calendário de pagamentos|भुगतान कैलेंडर
Analytics|Análisis|Analyses|Analysen|Análises|विश्लेषण
Expense Analytics|Análisis de gastos|Analyse des dépenses|Ausgabenanalyse|Análise de despesas|ख़र्च विश्लेषण
Price Intelligence|Inteligencia de precios|Suivi des prix|Preisanalyse|Inteligência de preços|मूल्य जानकारी
Usage Intelligence|Inteligencia de uso|Suivi de l’utilisation|Nutzungsanalyse|Inteligência de uso|उपयोग जानकारी
Savings Centre|Centro de ahorro|Centre d’économies|Sparzentrale|Central de economia|बचत केंद्र
Household|Hogar|Foyer|Haushalt|Família|परिवार
Household Manager|Gestión del hogar|Gestion du foyer|Haushaltsverwaltung|Gestão familiar|परिवार प्रबंधक
AI Advisor|Asesor IA|Conseiller IA|KI-Berater|Consultor IA|AI सलाहकार
SUBSCOPE Advisor|Asesor SUBSCOPE|Conseiller SUBSCOPE|SUBSCOPE-Berater|Consultor SUBSCOPE|SUBSCOPE सलाहकार
Reports|Informes|Rapports|Berichte|Relatórios|रिपोर्ट
Settings|Ajustes|Paramètres|Einstellungen|Configurações|सेटिंग्स
Import transactions|Importar movimientos|Importer des transactions|Transaktionen importieren|Importar transações|लेन-देन आयात करें
Provider directory|Directorio de proveedores|Annuaire des fournisseurs|Anbieterverzeichnis|Diretório de provedores|प्रदाता सूची
Welcome|Bienvenida|Bienvenue|Willkommen|Boas-vindas|स्वागत है
Welcome to SUBSCOPE|Bienvenido a SUBSCOPE|Bienvenue sur SUBSCOPE|Willkommen bei SUBSCOPE|Bem-vindo ao SUBSCOPE|SUBSCOPE में आपका स्वागत है
Sign in|Iniciar sesión|Se connecter|Anmelden|Entrar|साइन इन करें
Unlock|Desbloquear|Déverrouiller|Entsperren|Desbloquear|अनलॉक करें
Lock now|Bloquear ahora|Verrouiller maintenant|Jetzt sperren|Bloquear agora|अभी लॉक करें
Forgot passcode?|¿Olvidaste el código?|Code oublié ?|Code vergessen?|Esqueceu o código?|पासकोड भूल गए?
Continue without an account|Continuar sin cuenta|Continuer sans compte|Ohne Konto fortfahren|Continuar sem conta|बिना खाते के जारी रखें
Use another account|Usar otra cuenta|Utiliser un autre compte|Anderes Konto verwenden|Usar outra conta|दूसरा खाता इस्तेमाल करें
Add subscription|Añadir suscripción|Ajouter un abonnement|Abo hinzufügen|Adicionar assinatura|सदस्यता जोड़ें
Create subscription|Crear suscripción|Créer l’abonnement|Abo erstellen|Criar assinatura|सदस्यता बनाएँ
Add from directory|Añadir del directorio|Ajouter depuis l’annuaire|Aus Verzeichnis hinzufügen|Adicionar do diretório|सूची से जोड़ें
Browse providers|Ver proveedores|Parcourir les fournisseurs|Anbieter durchsuchen|Ver provedores|प्रदाता देखें
Add a provider not listed|Añadir un proveedor no listado|Ajouter un fournisseur absent|Nicht gelisteten Anbieter hinzufügen|Adicionar provedor não listado|सूची में न दिया प्रदाता जोड़ें
Import CSV|Importar CSV|Importer un CSV|CSV importieren|Importar CSV|CSV आयात करें
Import|Importar|Importer|Importieren|Importar|आयात
Export|Exportar|Exporter|Exportieren|Exportar|निर्यात
Export CSV|Exportar CSV|Exporter en CSV|CSV exportieren|Exportar CSV|CSV निर्यात करें
Download PDF|Descargar PDF|Télécharger le PDF|PDF herunterladen|Baixar PDF|PDF डाउनलोड करें
Download|Descargar|Télécharger|Herunterladen|Baixar|डाउनलोड
Download .ics|Descargar .ics|Télécharger le .ics|.ics herunterladen|Baixar .ics|.ics डाउनलोड करें
Print|Imprimir|Imprimer|Drucken|Imprimir|प्रिंट करें
Save|Guardar|Enregistrer|Speichern|Salvar|सहेजें
Save profile|Guardar perfil|Enregistrer le profil|Profil speichern|Salvar perfil|प्रोफ़ाइल सहेजें
Save preferences|Guardar preferencias|Enregistrer les préférences|Einstellungen speichern|Salvar preferências|प्राथमिकताएँ सहेजें
Cancel|Cancelar|Annuler|Abbrechen|Cancelar|रद्द करें
Close|Cerrar|Fermer|Schließen|Fechar|बंद करें
Delete|Eliminar|Supprimer|Löschen|Excluir|हटाएँ
Edit|Editar|Modifier|Bearbeiten|Editar|संपादित करें
View|Ver|Voir|Ansehen|Ver|देखें
Open|Abrir|Ouvrir|Öffnen|Abrir|खोलें
Remove|Quitar|Retirer|Entfernen|Remover|हटाएँ
Back|Atrás|Retour|Zurück|Voltar|वापस
Skip|Omitir|Passer|Überspringen|Pular|छोड़ें
Clear|Borrar|Effacer|Leeren|Limpar|साफ़ करें
Reset|Restablecer|Réinitialiser|Zurücksetzen|Redefinir|रीसेट करें
Reset period|Restablecer periodo|Réinitialiser la période|Zeitraum zurücksetzen|Redefinir período|अवधि रीसेट करें
Generate|Generar|Générer|Erstellen|Gerar|बनाएँ
Compare|Comparar|Comparer|Vergleichen|Comparar|तुलना करें
Dismiss|Descartar|Ignorer|Verwerfen|Dispensar|ख़ारिज करें
Restore|Restaurar|Restaurer|Wiederherstellen|Restaurar|पुनर्स्थापित करें
Reload|Recargar|Recharger|Neu laden|Recarregar|फिर से लोड करें
Change|Cambiar|Modifier|Ändern|Alterar|बदलें
Ask|Preguntar|Demander|Fragen|Perguntar|पूछें
OK|Aceptar|OK|OK|OK|ठीक है
Pause|Pausar|Suspendre|Pausieren|Pausar|रोकें
Reactivate|Reactivar|Réactiver|Reaktivieren|Reativar|फिर से चालू करें
Archive|Archivar|Archiver|Archivieren|Arquivar|संग्रहित करें
Mark cancelled|Marcar como cancelada|Marquer comme résilié|Als gekündigt markieren|Marcar como cancelada|रद्द के रूप में चिह्नित करें
Mark paid|Marcar como pagado|Marquer comme payé|Als bezahlt markieren|Marcar como pago|भुगतान हुआ चिह्नित करें
Mark all read|Marcar todo como leído|Tout marquer comme lu|Alle als gelesen markieren|Marcar tudo como lido|सब पढ़ा हुआ चिह्नित करें
Refunded|Reembolsado|Remboursé|Erstattet|Reembolsado|धनवापसी हुई
Paid|Pagado|Payé|Bezahlt|Pago|भुगतान हुआ
Failed|Fallido|Échoué|Fehlgeschlagen|Falhou|विफल
Overdue|Vencido|En retard|Überfällig|Atrasado|अतिदेय
Upcoming|Próximo|À venir|Anstehend|Próximo|आगामी
Unconfirmed|Sin confirmar|Non confirmé|Unbestätigt|Não confirmado|अपुष्ट
Cancelled|Cancelada|Résilié|Gekündigt|Cancelada|रद्द
Today|Hoy|Aujourd’hui|Heute|Hoje|आज
Name|Nombre|Nom|Name|Nome|नाम
Description|Descripción|Description|Beschreibung|Descrição|विवरण
Category|Categoría|Catégorie|Kategorie|Categoria|श्रेणी
All categories|Todas las categorías|Toutes les catégories|Alle Kategorien|Todas as categorias|सभी श्रेणियाँ
Price|Precio|Prix|Preis|Preço|मूल्य
New price|Nuevo precio|Nouveau prix|Neuer Preis|Novo preço|नया मूल्य
Currency|Moneda|Devise|Währung|Moeda|मुद्रा
Amount|Importe|Montant|Betrag|Valor|राशि
Date|Fecha|Date|Datum|Data|तारीख़
From|Desde|Du|Von|De|से
To|Hasta|Au|Bis|Até|तक
Status|Estado|Statut|Status|Status|स्थिति
Type|Tipo|Type|Typ|Tipo|प्रकार
Source|Fuente|Source|Quelle|Fonte|स्रोत
Reason|Motivo|Raison|Grund|Motivo|कारण
Notes|Notas|Notes|Notizen|Notas|नोट्स
Note|Nota|Note|Notiz|Nota|नोट
Owner|Titular|Propriétaire|Inhaber|Titular|मालिक
Member|Miembro|Membre|Mitglied|Membro|सदस्य
Role|Rol|Rôle|Rolle|Função|भूमिका
Subscription|Suscripción|Abonnement|Abonnement|Assinatura|सदस्यता
Billing|Facturación|Facturation|Abrechnung|Cobrança|बिलिंग
Billing frequency|Frecuencia de cobro|Fréquence de facturation|Abrechnungsintervall|Frequência de cobrança|बिलिंग आवृत्ति
Payment method|Método de pago|Moyen de paiement|Zahlungsmethode|Forma de pagamento|भुगतान का तरीका
Next payment|Próximo pago|Prochain paiement|Nächste Zahlung|Próximo pagamento|अगला भुगतान
Trial ends|Fin de la prueba|Fin de l’essai|Testphase endet|Fim do teste|ट्रायल समाप्ति
Trial end date|Fecha de fin de la prueba|Date de fin d’essai|Ende der Testphase|Data de fim do teste|ट्रायल समाप्ति तिथि
Cancellation deadline|Plazo de cancelación|Date limite de résiliation|Kündigungsfrist|Prazo de cancelamento|रद्दीकरण की अंतिम तिथि
Cancellation instructions|Instrucciones de cancelación|Instructions de résiliation|Kündigungshinweise|Instruções de cancelamento|रद्द करने के निर्देश
Monthly|Mensual|Mensuel|Monatlich|Mensal|मासिक
Weekly|Semanal|Hebdomadaire|Wöchentlich|Semanal|साप्ताहिक
Quarterly|Trimestral|Trimestriel|Vierteljährlich|Trimestral|तिमाही
Yearly|Anual|Annuel|Jährlich|Anual|वार्षिक
Per month|Al mes|Par mois|Pro Monat|Por mês|प्रति माह
Per year|Al año|Par an|Pro Jahr|Por ano|प्रति वर्ष
Monthly equivalent|Equivalente mensual|Équivalent mensuel|Monatlicher Gegenwert|Equivalente mensal|मासिक समतुल्य
Monthly equiv.|Equiv. mensual|Équiv. mensuel|Monatl. Gegenwert|Equiv. mensal|मासिक समतुल्य
Price history|Historial de precios|Historique des prix|Preisverlauf|Histórico de preços|मूल्य इतिहास
Price change|Cambio de precio|Changement de prix|Preisänderung|Alteração de preço|मूल्य परिवर्तन
Price increases|Subidas de precio|Hausses de prix|Preiserhöhungen|Aumentos de preço|मूल्य वृद्धि
Recent price changes|Cambios de precio recientes|Changements de prix récents|Letzte Preisänderungen|Alterações de preço recentes|हाल के मूल्य परिवर्तन
All price changes|Todos los cambios de precio|Tous les changements de prix|Alle Preisänderungen|Todas as alterações de preço|सभी मूल्य परिवर्तन
Record a price change|Registrar un cambio de precio|Enregistrer un changement de prix|Preisänderung erfassen|Registrar alteração de preço|मूल्य परिवर्तन दर्ज करें
Activity|Actividad|Activité|Aktivität|Atividade|गतिविधि
Receipts|Recibos|Reçus|Belege|Recibos|रसीदें
Receipt date|Fecha del recibo|Date du reçu|Belegdatum|Data do recibo|रसीद की तारीख़
Payments (last 12 months)|Pagos (últimos 12 meses)|Paiements (12 derniers mois)|Zahlungen (letzte 12 Monate)|Pagamentos (últimos 12 meses)|भुगतान (पिछले 12 महीने)
Upcoming payments|Próximos pagos|Paiements à venir|Anstehende Zahlungen|Próximos pagamentos|आगामी भुगतान
Payment forecast|Previsión de pagos|Prévision des paiements|Zahlungsprognose|Previsão de pagamentos|भुगतान पूर्वानुमान
Next 30 days|Próximos 30 días|30 prochains jours|Nächste 30 Tage|Próximos 30 dias|अगले 30 दिन
Recently added|Añadidas recientemente|Ajoutés récemment|Kürzlich hinzugefügt|Adicionadas recentemente|हाल में जोड़े गए
Most expensive|Las más caras|Les plus chers|Am teuersten|Mais caras|सबसे महँगी
Spending by category|Gasto por categoría|Dépenses par catégorie|Ausgaben nach Kategorie|Gastos por categoria|श्रेणी अनुसार ख़र्च
Spending by member|Gasto por miembro|Dépenses par membre|Ausgaben nach Mitglied|Gastos por membro|सदस्य अनुसार ख़र्च
Monthly spending trend|Tendencia de gasto mensual|Évolution mensuelle des dépenses|Monatlicher Ausgabentrend|Tendência de gastos mensais|मासिक ख़र्च रुझान
Monthly expenditure trend|Tendencia de gasto mensual|Évolution mensuelle des dépenses|Monatlicher Ausgabentrend|Tendência de gastos mensais|मासिक ख़र्च रुझान
Category distribution|Distribución por categoría|Répartition par catégorie|Verteilung nach Kategorie|Distribuição por categoria|श्रेणी वितरण
By payment method|Por método de pago|Par moyen de paiement|Nach Zahlungsmethode|Por forma de pagamento|भुगतान तरीके अनुसार
By billing frequency|Por frecuencia de cobro|Par fréquence de facturation|Nach Abrechnungsintervall|Por frequência de cobrança|बिलिंग आवृत्ति अनुसार
Highest-spend months|Meses de mayor gasto|Mois les plus dépensiers|Monate mit höchsten Ausgaben|Meses de maior gasto|सबसे ज़्यादा ख़र्च वाले महीने
Compare periods|Comparar periodos|Comparer des périodes|Zeiträume vergleichen|Comparar períodos|अवधियों की तुलना करें
Savings opportunities|Oportunidades de ahorro|Pistes d’économies|Sparmöglichkeiten|Oportunidades de economia|बचत के अवसर
Savings achieved|Ahorro conseguido|Économies réalisées|Erzielte Ersparnisse|Economia alcançada|प्राप्त बचत
Savings simulator|Simulador de ahorro|Simulateur d’économies|Sparrechner|Simulador de economia|बचत सिम्युलेटर
Savings tracker|Seguimiento del ahorro|Suivi des économies|Spar-Tracker|Acompanhamento da economia|बचत ट्रैकर
Opportunities|Oportunidades|Opportunités|Möglichkeiten|Oportunidades|अवसर
Recommendations|Recomendaciones|Recommandations|Empfehlungen|Recomendações|सुझाव
Proactive insights|Ideas proactivas|Conseils proactifs|Proaktive Hinweise|Insights proativos|सक्रिय सुझाव
Unusual charges|Cargos inusuales|Prélèvements inhabituels|Ungewöhnliche Abbuchungen|Cobranças incomuns|असामान्य शुल्क
Duplicate & overlapping subscriptions|Suscripciones duplicadas y solapadas|Abonnements en double ou redondants|Doppelte und überlappende Abos|Assinaturas duplicadas e sobrepostas|दोहराई और मिलती-जुलती सदस्यताएँ
Low-usage spend|Gasto con poco uso|Dépenses peu utilisées|Ausgaben bei geringer Nutzung|Gastos com pouco uso|कम उपयोग वाला ख़र्च
Record usage|Registrar uso|Enregistrer l’utilisation|Nutzung erfassen|Registrar uso|उपयोग दर्ज करें
Cost per use|Coste por uso|Coût par utilisation|Kosten pro Nutzung|Custo por uso|प्रति उपयोग लागत
Last used|Último uso|Dernière utilisation|Zuletzt genutzt|Último uso|आख़िरी उपयोग
Record cancellation|Registrar cancelación|Enregistrer une résiliation|Kündigung erfassen|Registrar cancelamento|रद्दीकरण दर्ज करें
Create goal|Crear objetivo|Créer un objectif|Ziel erstellen|Criar meta|लक्ष्य बनाएँ
Goal name|Nombre del objetivo|Nom de l’objectif|Name des Ziels|Nome da meta|लक्ष्य का नाम
Target date (optional)|Fecha objetivo (opcional)|Date cible (facultatif)|Zieldatum (optional)|Data-alvo (opcional)|लक्ष्य तिथि (वैकल्पिक)
Add member|Añadir miembro|Ajouter un membre|Mitglied hinzufügen|Adicionar membro|सदस्य जोड़ें
Members & permissions|Miembros y permisos|Membres et autorisations|Mitglieder und Berechtigungen|Membros e permissões|सदस्य और अनुमतियाँ
Shared payment calendar|Calendario de pagos compartido|Calendrier de paiements partagé|Gemeinsamer Zahlungskalender|Calendário de pagamentos compartilhado|साझा भुगतान कैलेंडर
Shared|Compartida|Partagé|Geteilt|Compartilhada|साझा
Rename household|Renombrar hogar|Renommer le foyer|Haushalt umbenennen|Renomear família|परिवार का नाम बदलें
Clear conversation|Borrar conversación|Effacer la conversation|Unterhaltung löschen|Limpar conversa|बातचीत साफ़ करें
More questions|Más preguntas|Plus de questions|Weitere Fragen|Mais perguntas|और सवाल
Monthly subscription expenditure|Gasto mensual en suscripciones|Dépenses mensuelles d’abonnements|Monatliche Abo-Ausgaben|Gasto mensal com assinaturas|मासिक सदस्यता ख़र्च
Annual subscription expenditure|Gasto anual en suscripciones|Dépenses annuelles d’abonnements|Jährliche Abo-Ausgaben|Gasto anual com assinaturas|वार्षिक सदस्यता ख़र्च
Upcoming payment commitments|Pagos comprometidos próximos|Paiements prévus|Anstehende Zahlungsverpflichtungen|Compromissos de pagamento futuros|आगामी भुगतान प्रतिबद्धताएँ
Category-based spending|Gasto por categoría|Dépenses par catégorie|Ausgaben nach Kategorie|Gastos por categoria|श्रेणी आधारित ख़र्च
Provider-based spending|Gasto por proveedor|Dépenses par fournisseur|Ausgaben nach Anbieter|Gastos por provedor|प्रदाता आधारित ख़र्च
Price change history|Historial de cambios de precio|Historique des changements de prix|Verlauf der Preisänderungen|Histórico de alterações de preço|मूल्य परिवर्तन इतिहास
Subscription cancellations|Cancelaciones de suscripciones|Résiliations d’abonnements|Abo-Kündigungen|Cancelamentos de assinaturas|सदस्यता रद्दीकरण
Household expenditure|Gasto del hogar|Dépenses du foyer|Haushaltsausgaben|Gastos da família|परिवार का ख़र्च
No records in this period.|No hay registros en este periodo.|Aucun enregistrement sur cette période.|Keine Einträge in diesem Zeitraum.|Nenhum registro neste período.|इस अवधि में कोई रिकॉर्ड नहीं।
No activity yet.|Aún no hay actividad.|Aucune activité pour l’instant.|Noch keine Aktivität.|Nenhuma atividade ainda.|अभी कोई गतिविधि नहीं।
No price changes recorded.|No hay cambios de precio registrados.|Aucun changement de prix enregistré.|Keine Preisänderungen erfasst.|Nenhuma alteração de preço registrada.|कोई मूल्य परिवर्तन दर्ज नहीं।
No charges in the last 12 months.|Sin cargos en los últimos 12 meses.|Aucun prélèvement sur les 12 derniers mois.|Keine Abbuchungen in den letzten 12 Monaten.|Nenhuma cobrança nos últimos 12 meses.|पिछले 12 महीनों में कोई शुल्क नहीं।
No payments in the next 30 days.|Sin pagos en los próximos 30 días.|Aucun paiement dans les 30 prochains jours.|Keine Zahlungen in den nächsten 30 Tagen.|Nenhum pagamento nos próximos 30 dias.|अगले 30 दिनों में कोई भुगतान नहीं।
No receipts saved for this subscription.|No hay recibos guardados para esta suscripción.|Aucun reçu enregistré pour cet abonnement.|Keine Belege für dieses Abo gespeichert.|Nenhum recibo salvo para esta assinatura.|इस सदस्यता के लिए कोई रसीद सहेजी नहीं गई।
Nothing scheduled on this day.|Nada programado este día.|Rien de prévu ce jour-là.|An diesem Tag ist nichts geplant.|Nada agendado neste dia.|इस दिन कुछ निर्धारित नहीं।
You’re all caught up.|Estás al día.|Vous êtes à jour.|Alles erledigt.|Tudo em dia.|आप पूरी तरह अपडेट हैं।
No matches|Sin resultados|Aucun résultat|Keine Treffer|Nenhum resultado|कोई मिलान नहीं
Something went wrong|Algo salió mal|Un problème est survenu|Etwas ist schiefgelaufen|Algo deu errado|कुछ ग़लत हो गया
Sample data is loaded.|Hay datos de ejemplo cargados.|Des données d’exemple sont chargées.|Beispieldaten sind geladen.|Dados de exemplo carregados.|नमूना डेटा लोड है।
Remove sample data|Quitar datos de ejemplo|Supprimer les données d’exemple|Beispieldaten entfernen|Remover dados de exemplo|नमूना डेटा हटाएँ
Load sample data|Cargar datos de ejemplo|Charger des données d’exemple|Beispieldaten laden|Carregar dados de exemplo|नमूना डेटा लोड करें
Sample data|Datos de ejemplo|Données d’exemple|Beispieldaten|Dados de exemplo|नमूना डेटा
Account|Cuenta|Compte|Konto|Conta|खाता
Profile|Perfil|Profil|Profil|Perfil|प्रोफ़ाइल
Notifications|Notificaciones|Notifications|Benachrichtigungen|Notificações|सूचनाएँ
Plan|Plan|Forfait|Tarif|Plano|प्लान
Categories|Categorías|Catégories|Kategorien|Categorias|श्रेणियाँ
Exchange rates|Tipos de cambio|Taux de change|Wechselkurse|Taxas de câmbio|विनिमय दरें
Integrations|Integraciones|Intégrations|Integrationen|Integrações|इंटीग्रेशन
Data & privacy|Datos y privacidad|Données et confidentialité|Daten und Datenschutz|Dados e privacidade|डेटा और गोपनीयता
Audit log|Registro de actividad|Journal d’audit|Änderungsprotokoll|Registro de auditoria|ऑडिट लॉग
Country|País|Pays|Land|País|देश
Time zone|Zona horaria|Fuseau horaire|Zeitzone|Fuso horário|समय क्षेत्र
Preferred display currency|Moneda de visualización|Devise d’affichage|Anzeigewährung|Moeda de exibição|पसंदीदा प्रदर्शन मुद्रा
Number & date format|Formato de números y fechas|Format des nombres et dates|Zahlen- und Datumsformat|Formato de números e datas|संख्या और तारीख़ प्रारूप
Language|Idioma|Langue|Sprache|Idioma|भाषा
Appearance|Apariencia|Apparence|Darstellung|Aparência|रूप
Match device|Igual que el dispositivo|Comme l’appareil|Wie Gerät|Igual ao dispositivo|डिवाइस के अनुसार
Dark|Oscuro|Sombre|Dunkel|Escuro|डार्क
Light|Claro|Clair|Hell|Claro|लाइट
Keyboard shortcuts|Atajos de teclado|Raccourcis clavier|Tastenkürzel|Atalhos de teclado|कीबोर्ड शॉर्टकट
Undo|Deshacer|Annuler|Rückgängig|Desfazer|पूर्ववत करें
Add anyway|Añadir de todos modos|Ajouter quand même|Trotzdem hinzufügen|Adicionar mesmo assim|फिर भी जोड़ें
You may already track this|Puede que ya registres esto|Vous suivez peut-être déjà ceci|Das erfassen Sie vielleicht schon|Talvez você já acompanhe isto|शायद आप इसे पहले से ट्रैक कर रहे हैं
Add a subscription|Añadir una suscripción|Ajouter un abonnement|Abo hinzufügen|Adicionar uma assinatura|सदस्यता जोड़ें
Search|Buscar|Rechercher|Suchen|Pesquisar|खोजें
Clear selection|Borrar selección|Effacer la sélection|Auswahl aufheben|Limpar seleção|चयन हटाएँ
Storage protection|Protección del almacenamiento|Protection du stockage|Speicherschutz|Proteção do armazenamento|स्टोरेज सुरक्षा
Protected|Protegido|Protégé|Geschützt|Protegido|सुरक्षित
Not guaranteed|No garantizado|Non garanti|Nicht garantiert|Não garantido|गारंटी नहीं
Not supported|No compatible|Non pris en charge|Nicht unterstützt|Não suportado|समर्थित नहीं
Back up your subscriptions|Haz una copia de tus suscripciones|Sauvegardez vos abonnements|Sichern Sie Ihre Abos|Faça backup das suas assinaturas|अपनी सदस्यताओं का बैकअप लें
Passcode lock & encryption|Bloqueo con código y cifrado|Verrouillage par code et chiffrement|Codesperre und Verschlüsselung|Bloqueio por código e criptografia|पासकोड लॉक और एन्क्रिप्शन
Turn on encryption|Activar cifrado|Activer le chiffrement|Verschlüsselung aktivieren|Ativar criptografia|एन्क्रिप्शन चालू करें
Turn off encryption|Desactivar cifrado|Désactiver le chiffrement|Verschlüsselung deaktivieren|Desativar criptografia|एन्क्रिप्शन बंद करें
Change passcode|Cambiar código|Changer le code|Code ändern|Alterar código|पासकोड बदलें
Current passcode|Código actual|Code actuel|Aktueller Code|Código atual|मौजूदा पासकोड
New passcode|Nuevo código|Nouveau code|Neuer Code|Novo código|नया पासकोड
Confirm passcode|Confirmar código|Confirmer le code|Code bestätigen|Confirmar código|पासकोड की पुष्टि करें
Auto-lock after inactivity|Bloqueo automático por inactividad|Verrouillage auto après inactivité|Automatisch sperren bei Inaktivität|Bloqueio automático por inatividade|निष्क्रियता के बाद स्वतः लॉक
Google sign-in|Inicio de sesión con Google|Connexion Google|Google-Anmeldung|Login com Google|Google साइन-इन
Sign in with Apple|Iniciar sesión con Apple|Se connecter avec Apple|Mit Apple anmelden|Entrar com Apple|Apple से साइन इन करें
Offline mode|Modo sin conexión|Mode hors ligne|Offline-Modus|Modo offline|ऑफ़लाइन मोड
Refresh now|Actualizar ahora|Actualiser maintenant|Jetzt aktualisieren|Atualizar agora|अभी रीफ़्रेश करें
Refresh rates|Actualizar tipos|Actualiser les taux|Kurse aktualisieren|Atualizar taxas|दरें रीफ़्रेश करें
Export my data|Exportar mis datos|Exporter mes données|Meine Daten exportieren|Exportar meus dados|मेरा डेटा निर्यात करें
Delete everything|Eliminar todo|Tout supprimer|Alles löschen|Excluir tudo|सब कुछ हटाएँ
Add category|Añadir categoría|Ajouter une catégorie|Kategorie hinzufügen|Adicionar categoria|श्रेणी जोड़ें
Entertainment|Entretenimiento|Divertissement|Unterhaltung|Entretenimento|मनोरंजन
Technology|Tecnología|Technologie|Technologie|Tecnologia|तकनीक
Lifestyle|Estilo de vida|Mode de vie|Lifestyle|Estilo de vida|जीवनशैली
Education|Educación|Éducation|Bildung|Educação|शिक्षा
Finance|Finanzas|Finances|Finanzen|Finanças|वित्त
Professional|Profesional|Professionnel|Beruflich|Profissional|पेशेवर
Other|Otro|Autre|Sonstiges|Outro|अन्य
None|Ninguno|Aucun|Keine|Nenhum|कोई नहीं
Free|Gratis|Gratuit|Kostenlos|Grátis|मुफ़्त
Premium|Premium|Premium|Premium|Premium|प्रीमियम
Pro|Pro|Pro|Pro|Pro|प्रो
Unavailable|No disponible|Indisponible|Nicht verfügbar|Indisponível|उपलब्ध नहीं
Coming soon|Próximamente|Bientôt disponible|Demnächst|Em breve|जल्द आ रहा है
Search subscriptions, providers, pages…|Buscar suscripciones, proveedores, páginas…|Rechercher abonnements, fournisseurs, pages…|Abos, Anbieter, Seiten suchen…|Buscar assinaturas, provedores, páginas…|सदस्यताएँ, प्रदाता, पेज खोजें…
Notes (optional)|Notas (opcional)|Notes (facultatif)|Notizen (optional)|Notas (opcional)|नोट्स (वैकल्पिक)
Note (optional), e.g. invoice number|Nota (opcional), p. ej. n.º de factura|Note (facultatif), ex. n° de facture|Notiz (optional), z. B. Rechnungsnummer|Nota (opcional), ex.: nº da fatura|नोट (वैकल्पिक), जैसे चालान संख्या
📎 Add receipt photo or PDF|📎 Añadir foto o PDF del recibo|📎 Ajouter une photo ou un PDF du reçu|📎 Belegfoto oder PDF hinzufügen|📎 Adicionar foto ou PDF do recibo|📎 रसीद की फ़ोटो या PDF जोड़ें
Monthly recurring|Recurrente mensual|Récurrent mensuel|Monatlich wiederkehrend|Recorrente mensal|मासिक आवर्ती
Monthly equivalent of all active plans|Equivalente mensual de todos los planes activos|Équivalent mensuel de tous les abonnements actifs|Monatlicher Gegenwert aller aktiven Abos|Equivalente mensal de todos os planos ativos|सभी सक्रिय प्लान का मासिक समतुल्य
Next 12 months|Próximos 12 meses|12 prochains mois|Nächste 12 Monate|Próximos 12 meses|अगले 12 महीने
Active subscriptions|Suscripciones activas|Abonnements actifs|Aktive Abos|Assinaturas ativas|सक्रिय सदस्यताएँ
Next 7 days|Próximos 7 días|7 prochains jours|Nächste 7 Tage|Próximos 7 dias|अगले 7 दिन
Charged this month so far|Cobrado este mes hasta ahora|Prélevé ce mois-ci|Diesen Monat bisher abgebucht|Cobrado neste mês até agora|इस महीने अब तक का शुल्क
Potential savings|Ahorro potencial|Économies possibles|Mögliche Ersparnis|Economia potencial|संभावित बचत
Largest category|Categoría principal|Catégorie principale|Größte Kategorie|Maior categoria|सबसे बड़ी श्रेणी
Price changes recorded|Cambios de precio registrados|Changements de prix enregistrés|Erfasste Preisänderungen|Alterações de preço registradas|दर्ज मूल्य परिवर्तन
See Price Intelligence|Ver inteligencia de precios|Voir le suivi des prix|Zur Preisanalyse|Ver inteligência de preços|मूल्य जानकारी देखें
Ask the advisor|Preguntar al asesor|Demander au conseiller|Berater fragen|Perguntar ao consultor|सलाहकार से पूछें
All subscriptions|Todas las suscripciones|Tous les abonnements|Alle Abos|Todas as assinaturas|सभी सदस्यताएँ
Details|Detalles|Détails|Details|Detalhes|विवरण
Active|Activa|Actif|Aktiv|Ativa|सक्रिय
Paused|En pausa|En pause|Pausiert|Pausada|रुकी हुई
Trial|Prueba|Essai|Testphase|Teste|ट्रायल
Archived|Archivada|Archivé|Archiviert|Arquivada|संग्रहित
Monthly vs annual billing|Facturación mensual vs. anual|Facturation mensuelle ou annuelle|Monatliche vs. jährliche Abrechnung|Cobrança mensal vs. anual|मासिक बनाम वार्षिक बिलिंग
AI insights|Ideas de IA|Analyses IA|KI-Einblicke|Insights de IA|AI सुझाव
Based on usage you recorded|Según el uso que registraste|D’après l’utilisation enregistrée|Basierend auf Ihrer erfassten Nutzung|Com base no uso que você registrou|आपके दर्ज उपयोग के आधार पर
Video streaming|Streaming de vídeo|Streaming vidéo|Video-Streaming|Streaming de vídeo|वीडियो स्ट्रीमिंग
Music streaming|Streaming de música|Streaming musical|Musik-Streaming|Streaming de música|म्यूज़िक स्ट्रीमिंग
Gaming|Videojuegos|Jeux vidéo|Gaming|Jogos|गेमिंग
Digital media|Medios digitales|Médias numériques|Digitale Medien|Mídia digital|डिजिटल मीडिया
Cloud storage|Almacenamiento en la nube|Stockage cloud|Cloud-Speicher|Armazenamento em nuvem|क्लाउड स्टोरेज
Software|Software|Logiciels|Software|Software|सॉफ़्टवेयर
Productivity tools|Herramientas de productividad|Outils de productivité|Produktivitäts-Tools|Ferramentas de produtividade|उत्पादकता टूल
AI services|Servicios de IA|Services d’IA|KI-Dienste|Serviços de IA|AI सेवाएँ
Cybersecurity|Ciberseguridad|Cybersécurité|Cybersicherheit|Cibersegurança|साइबर सुरक्षा
Website hosting|Alojamiento web|Hébergement web|Webhosting|Hospedagem de sites|वेबसाइट होस्टिंग
Gym memberships|Gimnasios|Salles de sport|Fitnessstudios|Academias|जिम सदस्यता
Fitness applications|Apps de fitness|Applis de fitness|Fitness-Apps|Apps de fitness|फ़िटनेस ऐप
Food delivery memberships|Membresías de comida a domicilio|Abonnements de livraison de repas|Lieferdienst-Mitgliedschaften|Assinaturas de delivery|फ़ूड डिलीवरी सदस्यता
Shopping memberships|Membresías de compras|Abonnements shopping|Shopping-Mitgliedschaften|Assinaturas de compras|शॉपिंग सदस्यता
Online learning|Aprendizaje en línea|Formation en ligne|Online-Lernen|Ensino online|ऑनलाइन पढ़ाई
Educational software|Software educativo|Logiciels éducatifs|Lernsoftware|Software educacional|शैक्षिक सॉफ़्टवेयर
Professional certifications|Certificaciones profesionales|Certifications professionnelles|Berufszertifikate|Certificações profissionais|पेशेवर प्रमाणपत्र
Insurance premiums|Primas de seguros|Primes d’assurance|Versicherungsbeiträge|Prêmios de seguro|बीमा प्रीमियम
Financial services|Servicios financieros|Services financiers|Finanzdienste|Serviços financeiros|वित्तीय सेवाएँ
Investment platform fees|Comisiones de inversión|Frais de plateformes d’investissement|Gebühren für Anlageplattformen|Taxas de plataformas de investimento|निवेश प्लेटफ़ॉर्म शुल्क
Internet|Internet|Internet|Internet|Internet|इंटरनेट
Mobile plans|Planes móviles|Forfaits mobiles|Mobilfunktarife|Planos de celular|मोबाइल प्लान
Utilities|Suministros|Services publics|Nebenkosten|Contas de consumo|उपयोगिता बिल
Home services|Servicios del hogar|Services à domicile|Haushaltsdienste|Serviços domésticos|घरेलू सेवाएँ
Business software|Software empresarial|Logiciels professionnels|Business-Software|Software empresarial|बिज़नेस सॉफ़्टवेयर
Design tools|Herramientas de diseño|Outils de design|Design-Tools|Ferramentas de design|डिज़ाइन टूल
Development tools|Herramientas de desarrollo|Outils de développement|Entwicklungstools|Ferramentas de desenvolvimento|डेवलपमेंट टूल
Productivity platforms|Plataformas de productividad|Plateformes de productivité|Produktivitätsplattformen|Plataformas de produtividade|उत्पादकता प्लेटफ़ॉर्म
Uncategorised|Sin categoría|Non classé|Ohne Kategorie|Sem categoria|अवर्गीकृत
Credit card|Tarjeta de crédito|Carte de crédit|Kreditkarte|Cartão de crédito|क्रेडिट कार्ड
Debit card|Tarjeta de débito|Carte de débit|Debitkarte|Cartão de débito|डेबिट कार्ड
Bank transfer / direct debit|Transferencia / domiciliación|Virement / prélèvement|Überweisung / Lastschrift|Transferência / débito automático|बैंक ट्रांसफ़र / ऑटो-डेबिट
App store billing|Cobro de la tienda de apps|Facturation via l’App Store|App-Store-Abrechnung|Cobrança da loja de apps|ऐप स्टोर बिलिंग
Gift card / credit|Tarjeta regalo / saldo|Carte cadeau / crédit|Gutschein / Guthaben|Vale-presente / crédito|गिफ़्ट कार्ड / क्रेडिट
📅 Add to my calendar|📅 Añadir a mi calendario|📅 Ajouter à mon calendrier|📅 Zu meinem Kalender hinzufügen|📅 Adicionar ao meu calendário|📅 मेरे कैलेंडर में जोड़ें
`;

let DICT = null;
function dict() {
  if (DICT) return DICT;
  DICT = {};
  for (const line of TABLE.trim().split('\n')) {
    const [en, ...rest] = line.split('|');
    DICT[en] = Object.fromEntries(COLS.map((l, i) => [l, rest[i]]));
  }
  return DICT;
}

export function getLanguage() {
  const l = localStorage.getItem(KEY);
  return LANGUAGES.some(([c]) => c === l) ? l : 'en';
}

export function setLanguage(code) {
  if (code === 'en') localStorage.removeItem(KEY); else localStorage.setItem(KEY, code);
}

/** Translate one exact English interface string (returns the input if unknown). */
export function t(s, lang = getLanguage()) {
  if (lang === 'en' || !s) return s;
  return dict()[s]?.[lang] || s;
}

const ATTRS = ['placeholder', 'aria-label', 'title'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE']);

// Phrases that contain a value (a name, a count) are matched by pattern.
const GREET = {
  morning: { es: 'Buenos días', fr: 'Bonjour', de: 'Guten Morgen', pt: 'Bom dia', hi: 'सुप्रभात' },
  afternoon: { es: 'Buenas tardes', fr: 'Bon après-midi', de: 'Guten Tag', pt: 'Boa tarde', hi: 'नमस्कार' },
  evening: { es: 'Buenas noches', fr: 'Bonsoir', de: 'Guten Abend', pt: 'Boa noite', hi: 'शुभ संध्या' },
};
const PATTERNS = [
  [/^Good (morning|afternoon|evening)(, .+)?$/, (m, lang) => GREET[m[1]][lang] + (m[2] || '')],
  // "+ Add subscription", "Calendar →", "Gym memberships 27%"
  [/^(\+ )(.+)$/, (m, lang) => (dict()[m[2]]?.[lang] ? m[1] + dict()[m[2]][lang] : null)],
  [/^(.+?)( →| ↗)$/, (m, lang) => (dict()[m[1]]?.[lang] ? dict()[m[1]][lang] + m[2] : null)],
  [/^(.+) (\d+(?:\.\d+)?%)$/, (m, lang) => (dict()[m[1]]?.[lang] ? dict()[m[1]][lang] + ' ' + m[2] : null)],
];

function translateText(node, lang) {
  const raw = node.nodeValue;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 120) return;
  let hit = dict()[trimmed]?.[lang];
  if (!hit) for (const [re, fn] of PATTERNS) { const m = re.exec(trimmed); if (m) { hit = fn(m, lang); if (hit) break; } }
  if (!hit || hit === trimmed) return;
  // An <option> without a value submits its text, so pin the English value first.
  const opt = node.parentElement;
  if (opt?.tagName === 'OPTION' && !opt.hasAttribute('value')) opt.setAttribute('value', opt.value);
  node.nodeValue = raw.replace(trimmed, hit);
}

function translateTree(root, lang) {
  if (root.nodeType === 3) { if (!root.parentElement?.closest('[data-no-i18n]')) translateText(root, lang); return; }
  if (root.nodeType !== 1 || SKIP.has(root.tagName) || root.closest?.('[data-no-i18n]')) return;
  for (const a of ATTRS) { const v = root.getAttribute?.(a); const hit = v && dict()[v.trim()]?.[lang]; if (hit) root.setAttribute(a, hit); }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.nodeType === 1 && (SKIP.has(n.tagName) || n.hasAttribute('data-no-i18n')) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  let n;
  while ((n = walker.nextNode())) {
    if (n.nodeType === 3) translateText(n, lang);
    else for (const a of ATTRS) { const v = n.getAttribute(a); const hit = v && dict()[v.trim()]?.[lang]; if (hit) n.setAttribute(a, hit); }
  }
}

/** Start translating the page. Call once at startup. */
export function initI18n() {
  const lang = getLanguage();
  document.documentElement.lang = lang;
  if (lang === 'en') return;
  translateTree(document.body, lang);
  new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === 'characterData') translateText(m.target, lang);
      else if (m.type === 'attributes') { const v = m.target.getAttribute(m.attributeName); const hit = v && dict()[v.trim()]?.[lang]; if (hit) m.target.setAttribute(m.attributeName, hit); }
      else m.addedNodes.forEach((n) => translateTree(n, lang));
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
