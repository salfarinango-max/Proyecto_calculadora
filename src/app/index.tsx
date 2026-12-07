import * as SQLite from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

const dbPromise = SQLite.openDatabaseAsync('proyecto_calculadora.db');

export default function HomeScreen() {
  const [operationText, setOperationText] = useState('');
  const [display, setDisplay] = useState('0');
  const [justCalculated, setJustCalculated] = useState(false);
  const [history, setHistory] = useState<any[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    initializeDatabase();
  }, []);

  async function initializeDatabase() {
    try {
      const db = await dbPromise;
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS historial (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          operacion TEXT NOT NULL,
          resultado TEXT NOT NULL,
          fecha TEXT NOT NULL
        );
      `);
      await loadHistory();
    } catch (error) {
      console.log('Error SQLite:', error);
    }
  }

  async function loadHistory() {
    try {
      const db = await dbPromise;
      const rows = await db.getAllAsync(
        'SELECT * FROM historial ORDER BY id DESC'
      );
      setHistory(rows);
    } catch (error) {
      console.log('Error al cargar historial:', error);
    }
  }

  async function saveHistory(expression: string, result: string) {
    try {
      const db = await dbPromise;
      await db.runAsync(
        'INSERT INTO historial (operacion, resultado, fecha) VALUES (?, ?, ?)',
        expression,
        result,
        new Date().toLocaleString()
      );
      await loadHistory();
    } catch (error) {
      console.log('Error al guardar:', error);
    }
  }

  async function clearHistory() {
    try {
      const db = await dbPromise;
      await db.runAsync('DELETE FROM historial');
      setHistory([]);
    } catch (error) {
      console.log('Error al borrar historial:', error);
    }
  }

  function pressNumber(value: string) {
    if (justCalculated) {
      // Empieza una operación nueva y reinicia el resultado de abajo a 0
      setOperationText(value === '.' ? '0.' : value);
      setDisplay('0');
      setJustCalculated(false);
      return;
    }

    // Evita poner dos puntos decimales en el mismo número
    const parts = operationText.split(/[\+\-\×\÷]/);
    const currentNumber = parts[parts.length - 1];
    if (value === '.' && currentNumber.includes('.')) return;

    if (operationText === '' && value === '.') {
      setOperationText('0.');
    } else if (operationText === '0' && value !== '.') {
      setOperationText(value);
    } else {
      setOperationText(operationText + value);
    }
  }

  function pressOperator(op: string) {
    const operators = ['+', '-', '×', '÷'];

    if (justCalculated) {
      // Si acabas de calcular y aplastas un operador, continúa usando el resultado anterior
      const base = display === 'Error' ? '0' : display;
      setOperationText(`${base} ${op} `);
      setDisplay('0');
      setJustCalculated(false);
      return;
    }

    if (operationText === '') {
      setOperationText(`0 ${op} `);
      return;
    }

    const trimmed = operationText.trim();
    const lastChar = trimmed[trimmed.length - 1];

    // Si el último carácter ya es un operador, lo reemplaza
    if (operators.includes(lastChar)) {
      setOperationText(trimmed.slice(0, -1).trim() + ` ${op} `);
    } else {
      setOperationText(`${trimmed} ${op} `);
    }
  }

  function calculate() {
    const cleanExpr = operationText.trim();
    if (!cleanExpr) return;

    const operators = ['+', '-', '×', '÷'];
    if (operators.includes(cleanExpr[cleanExpr.length - 1])) return;

    try {
      // Convierte los símbolos visuales a operadores reales de JavaScript
      const jsFormula = cleanExpr
        .replace(/×/g, '*')
        .replace(/÷/g, '/');

      if (/\/ 0(?!\.)/.test(jsFormula) || /\/0(?!\.)/.test(jsFormula)) {
        setDisplay('Error');
        setJustCalculated(true);
        return;
      }

      const rawResult = Function(`"use strict"; return (${jsFormula})`)();

      if (!isFinite(rawResult) || isNaN(rawResult)) {
        setDisplay('Error');
        setJustCalculated(true);
        return;
      }

      const formatted = String(Number(rawResult.toPrecision(10)));

      // Solo al presionar '=' se muestra el resultado abajo
      setDisplay(formatted);
      setJustCalculated(true);
      saveHistory(cleanExpr, formatted);
    } catch {
      setDisplay('Error');
      setJustCalculated(true);
    }
  }

  function pressButton(value: string) {
    if (value === 'AC') {
      setOperationText('');
      setDisplay('0');
      setJustCalculated(false);
    } else if (value === 'DEL') {
      if (justCalculated) {
        setOperationText('');
        setDisplay('0');
        setJustCalculated(false);
        return;
      }
      // Borra el último carácter (o el operador con sus espacios)
      if (operationText.endsWith(' ')) {
        setOperationText(operationText.slice(0, -3));
      } else {
        setOperationText(operationText.slice(0, -1));
      }
    } else if (value === '%') {
      if (!operationText) return;
      const parts = operationText.trim().split(' ');
      const last = Number(parts[parts.length - 1]);
      if (!isNaN(last)) {
        parts[parts.length - 1] = String(last / 100);
        setOperationText(parts.join(' '));
      }
    } else if (value === '+/-') {
      if (!operationText) return;
      const parts = operationText.trim().split(' ');
      const last = Number(parts[parts.length - 1]);
      if (!isNaN(last) && last !== 0) {
        parts[parts.length - 1] = String(last * -1);
        setOperationText(parts.join(' '));
      }
    } else if (['+', '-', '×', '÷'].includes(value)) {
      pressOperator(value);
    } else if (value === '=') {
      calculate();
    } else {
      pressNumber(value);
    }
  }

  function renderButton(value: string, type = 'number') {
    return (
      <TouchableOpacity
        key={value}
        style={[
          styles.button,
          type === 'operator' && styles.operatorButton,
          type === 'action' && styles.actionButton,
          value === '=' && styles.equalButton
        ]}
        onPress={() => pressButton(value)}
        activeOpacity={0.7}
      >
        <Text style={[
          styles.buttonText,
          type !== 'number' && styles.specialText
        ]}>
          {value === 'DEL' ? '⌫' : value}
        </Text>
      </TouchableOpacity>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />

      <View style={styles.header}>
        <Text style={styles.logo}>PROYECTO CALCULADORA</Text>

        <TouchableOpacity
          style={styles.historyButton}
          onPress={() => setShowHistory(!showHistory)}
        >
          <Text style={styles.historyIcon}>⏱</Text>
          <Text style={styles.historyLabel}>Historial</Text>
        </TouchableOpacity>
      </View>

      {showHistory ? (
        <View style={styles.historyContainer}>
          <View style={styles.historyHeader}>
            <Text style={styles.historyTitle}>Historial de cálculos</Text>
            <TouchableOpacity onPress={clearHistory}>
              <Text style={styles.clearText}>Borrar todo</Text>
            </TouchableOpacity>
          </View>

          <ScrollView>
            {history.length === 0 ? (
              <Text style={styles.emptyText}>
                Todavía no tienes operaciones guardadas.
              </Text>
            ) : (
              history.map((item) => (
                <View key={item.id} style={styles.historyItem}>
                  <Text style={styles.expression}>{item.operacion}</Text>
                  <Text style={styles.resultHistory}>= {item.resultado}</Text>
                  <Text style={styles.date}>{item.fecha}</Text>
                </View>
              ))
            )}
          </ScrollView>

          <TouchableOpacity
            style={styles.backButton}
            onPress={() => setShowHistory(false)}
          >
            <Text style={styles.backText}>Volver a calcular</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <View style={styles.displayContainer}>
            {/* Aquí se escribe lo que vas aplastando */}
            <Text style={styles.operationText} numberOfLines={1} adjustsFontSizeToFit>
              {operationText || ' '}
            </Text>

            <Text style={styles.displayLabel}>RESULTADO</Text>

            {/* Aquí se queda en 0 hasta que aplastas '=' */}
            <Text
              style={styles.display}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {display}
            </Text>
          </View>

          <View style={styles.keypad}>
            {renderButton('AC', 'action')}
            {renderButton('DEL', 'action')}
            {renderButton('%', 'action')}
            {renderButton('÷', 'operator')}

            {renderButton('7')}
            {renderButton('8')}
            {renderButton('9')}
            {renderButton('×', 'operator')}

            {renderButton('4')}
            {renderButton('5')}
            {renderButton('6')}
            {renderButton('-', 'operator')}

            {renderButton('1')}
            {renderButton('2')}
            {renderButton('3')}
            {renderButton('+', 'operator')}

            {renderButton('+/-', 'action')}
            {renderButton('0')}
            {renderButton('.')}
            {renderButton('=', 'equal')}
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#11111B',
    paddingHorizontal: 20,
    paddingTop: 15
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20
  },
  logo: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 0.8,
    flexShrink: 1,
    marginRight: 10
  },
  historyButton: {
    backgroundColor: '#252438',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
    alignItems: 'center'
  },
  historyIcon: {
    color: '#B69AFF',
    fontSize: 18
  },
  historyLabel: {
    color: '#FFFFFF',
    fontSize: 10
  },
  displayContainer: {
    flex: 1,
    minHeight: 140,
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
    paddingBottom: 25,
    paddingHorizontal: 10
  },
  operationText: {
    color: '#B69AFF',
    fontSize: 32,
    fontWeight: '500',
    marginBottom: 14
  },
  displayLabel: {
    color: '#85849B',
    fontSize: 12,
    letterSpacing: 3,
    marginBottom: 6
  },
  display: {
    color: '#FFFFFF',
    fontSize: 64,
    fontWeight: '300'
  },
  keypad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
    paddingBottom: 20
  },
  button: {
    width: '22%',
    height: 68,
    backgroundColor: '#242437',
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center'
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '500'
  },
  operatorButton: {
    backgroundColor: '#6845C4'
  },
  actionButton: {
    backgroundColor: '#343249'
  },
  equalButton: {
    backgroundColor: '#9B75FF'
  },
  specialText: {
    color: '#D2C3FF'
  },
  historyContainer: {
    flex: 1,
    paddingTop: 20
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20
  },
  historyTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: 'bold'
  },
  clearText: {
    color: '#FF8585',
    fontSize: 13
  },
  emptyText: {
    color: '#88889B',
    textAlign: 'center',
    marginTop: 50
  },
  historyItem: {
    backgroundColor: '#242437',
    padding: 16,
    borderRadius: 15,
    marginBottom: 12
  },
  expression: {
    color: '#A9A6BA',
    fontSize: 15
  },
  resultHistory: {
    color: '#FFFFFF',
    fontSize: 23,
    fontWeight: 'bold',
    marginTop: 5
  },
  date: {
    color: '#77778C',
    fontSize: 10,
    marginTop: 8
  },
  backButton: {
    backgroundColor: '#6845C4',
    padding: 16,
    borderRadius: 15,
    alignItems: 'center',
    marginVertical: 15
  },
  backText: {
    color: '#FFFFFF',
    fontWeight: 'bold'
  }
});