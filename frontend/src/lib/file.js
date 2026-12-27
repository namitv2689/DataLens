const LARGEST = 10 * 1024 * 1024

/** Says what is wrong with a chosen file, or returns null when it can be imported. */
export function checkFile({ name, size }) {
  if (!/\.(csv|xlsx)$/i.test(name)) return `${name} can’t be used. Choose a CSV or Excel (.xlsx) file.`
  if (size === 0) return `${name} is empty. Choose a file that has records in it.`
  if (size > LARGEST) return `${name} is larger than 10 MB. Choose a smaller file, or split it by year.`
  return null
}
