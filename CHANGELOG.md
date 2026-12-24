# KG Transit changelog

## 4.11.0

- **With KG Cities, coins on sheets are US coins.** A gold piece is a quarter, a platinum piece a dollar, electrum a dime, silver a nickel and copper a penny. Before, a gold piece counted as 10 cents.
- **City train fares are now their real prices.** They were already stored as US coins but were undercharged: Boston in 1986 was $0.30 and is now $0.75.
- If you set a fare yourself in a KG Cities scene, check it in the network editor. It keeps its number and coin, and the coin's value has changed.
- Update KG Cities to 0.18.12 as well, so both modules count coins the same way.
- Without KG Cities nothing changes: fares and wallets use D&D coins.
- The "copper per dollar" setting is gone: a dollar is always one platinum piece.
- Needs Foundry V14. Update notes now show in 3DS:ATLAS, when it is installed.
